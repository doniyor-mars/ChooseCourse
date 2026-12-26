import test from 'node:test'
import assert from 'node:assert/strict'
import { defaults, findCourses, prepareCatalog } from '../src/lib/catalog.js'

const course = {
  title: 'IELTS',
  category_id: 3,
  price_currency: 'UZS',
  format: 'offline',
  age_group: 'teens',
  price_min: 100,
  price_max: 200,
  centers: {
    name: 'Учёба',
    branches: [
      { id: 'a', district_id: 1, rating: 4.8, rating_source: 'fixture',rating_checked_at:'2026-12-24',rating_count:5 },
      { id: 'b', district_id: 2, rating: 4.3, rating_source: 'fixture',rating_checked_at:'2026-12-24',rating_count:8 },
    ],
  },
}
const { items } = prepareCatalog({
  courses: [
    { ...course, id: 1, branch_id: 'b' },
    { ...course, id: 2, price_min: 300, price_max: null, age_group: 'all' },
    { ...course, id: 3, price_min: null, price_max: null, centers: null, format: 'online' },
  ],
  categories: [
    { id: 3, parent_id: 2, name: 'IELTS' },
    { id: 1, name: 'Языки' },
    { id: 2, parent_id: 1, name: 'Английский' },
  ],
  districts: [
    { id: 1, name: 'Сергели' },
    { id: 2, name: 'Мирабад' },
  ],
})
const ids = (filters) => findCourses(items, { ...defaults, ...filters }).map((item) => item.id)

test('Фильтр города отличает одноимённые районы и оставляет онлайн-курсы', () => {
  const cityItems = items.map((c) => ({
    ...c,
    branches: c.branches.map((b) => ({ ...b, city: b.district_id === 1 ? 'А' : 'Б' })),
  }))
  assert.deepEqual(
    findCourses(cityItems, { ...defaults, city: 'А' }).map((c) => c.id),
    [2, 3],
  )
  assert.equal(findCourses(cityItems, { ...defaults, city: 'А', district: '2' }).length, 0)
})

test('Пересечение диапазонов включает границы и исключает неизвестную цену', () => {
  assert.deepEqual(ids({ min: '200', max: '300' }), [2, 1])
  assert.deepEqual(ids({ max: '100' }), [1])
  assert.deepEqual(ids({ min: '150', max: '160' }), [1])
  assert.deepEqual(ids({ min: '201', max: '299' }), [])
  assert.deepEqual(ids({ min: '500' }), [2])
})
test('Учитываем весь путь категории и ищем слова без учёта регистра и ё', () => {
  const scoped=findCourses(items,{...defaults,category:'1',search:'учеба iElTs английский мирабад'})
  // Both courses resolve to the same branch. Its verified rating is identical for both.
  assert.deepEqual(scoped.map(c=>[c.id,c.best.id,c.best.rating]),[[1,'b',4.3],[2,'b',4.3]])
  assert.deepEqual(ids({ category: '4' }), [])
})
test('Филиал и рейтинг зависят от района и привязки курса', () => {
  assert.deepEqual(ids({ district: '1' }), [2])
  assert.equal(findCourses(items, { ...defaults, district: '2' })[0].best.rating, 4.3)
})
test('Фильтры работают вместе, курсы для всех возрастов подходят взрослым', () => {
  assert.deepEqual(ids({ age: 'adults', format: 'offline' }), [2])
  assert.deepEqual(ids({ age: 'teens', format: 'online' }), [3])
})
test('Неизвестная цена или оценка остаются в конце', () => {
  assert.deepEqual(ids({}), [2, 1, 3])
  assert.deepEqual(ids({ sort: 'cheap' }), [1, 2, 3])
  assert.deepEqual(ids({ sort: 'expensive' }), [2, 1, 3])
})

test('Поиск по языкам, описанию и адресу. Онлайн не наследует филиалы', () => {
  const data = prepareCatalog({
    categories: [],
    districts: [],
    courses: [
      { ...course, id: 10, title: 'Английский язык', format: 'online' },
      {
        ...course,
        id: 11,
        title: 'IT',
        description: 'Python для начинающих',
        centers: { name: 'Студия', branches: [{ id: 1, address: 'Беруни' }] },
      },
    ],
  })
  for (const search of ['English', ' INGLIZ   tili ', 'английский']) {
    const found = findCourses(data.items, { ...defaults, search })
    assert.deepEqual(
      found.map((c) => c.id),
      [10],
    )
    assert.equal(found[0].branches.length, 0)
  }
  for (const search of ['Python', 'Беруни', 'Студия', 'Dasturlash', 'IT'])
    assert.deepEqual(
      findCourses(data.items, { ...defaults, search }).map((c) => c.id),
      [11],
    )
})
