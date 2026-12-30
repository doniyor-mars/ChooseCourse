import test from 'node:test'
test('IT не совпадает с произвольной буквой i', () => {
  const params = extract('English for beginners', { ...data, tree: new Map([[1, [{ name: 'IT' }]]]) })
  assert.equal(params.search, 'english')
  assert.equal(params.category, '')
})
import assert from 'node:assert/strict'
import { extract, recommend } from '../src/lib/assistant.js'
test('District disambiguation, specific category and teen age', () => {
  const ref = {
    tree: new Map([[1,[{name:'JavaScript'}]],[2,[{name:'Java'}]]]),
    cities:['Ташкент','Самарканд'],
    districts:[{id:1,city:'Ташкент',name:'Центральный'},{id:2,city:'Самарканд',name:'Центральный'}]
  }
  const p=extract('JavaScript для подростка в Самарканде, Центральный район',ref)
  assert.equal(p.category,'1')
  assert.equal(p.age,'teens')
  assert.equal(p.district,'2')
  assert.equal(extract('Центральный район',ref).district,'')
})
const data = {
  cities: ['Ташкент'],
  districts: [{ id: 1, name: 'Чиланзар' }],
  tree: new Map([[2, [{ name: 'Английский' }]]]),
  items: [],
}
test('Параметры естественного запроса и пустой каталог', () => {
  const f = extract(
    'Мне 16 лет, хочу изучать английский, живу на Чиланзаре, бюджет 700 тысяч сум в месяц',
    data,
  )
  assert.equal(f.max, '700000')
  assert.equal(f.age, 'teens')
  assert.equal(f.category, '2')
  assert.equal(f.district, '1')
  assert.ok(f.monthly)
  assert.deepEqual(recommend(data, f), [])
  assert.equal(extract('Frontend рядом до миллиона вечером', data).max, '1000000')
})

import {chatChoice, replyLanguage} from '../src/lib/chatChoice.js'
test('Comparison inherits explicit filters only, without the prompt or coordinates',()=>{
 const choice=chatChoice({category:'9',search:'fallback',max:'900000',age:'teens',format:'online',schedule:'evening',city:'City',text:'private',near:true},new Map([[9,[{name:'English'}]]]))
 assert.deepEqual(choice,{subject:'English',max:'900000',age:'teens',format:'online',schedule:'evening',period:'month'})
 assert.equal(chatChoice({max:'-1'}).max,'')
})
test('Chat language follows the question and retains neutral follow-ups',()=>{
 assert.equal(replyLanguage('Toshkentda ingliz tili kurslari','ru'),'uz')
 assert.equal(replyLanguage('А онлайн?', 'uz'),'ru')
 assert.equal(replyLanguage('IELTS?', 'uz'),'uz')
 assert.equal(replyLanguage('Find Python courses', 'ru'),'en')
})

import {matchScore} from '../src/lib/match.js'
test('Unknown affordability cannot be presented as a perfect match',()=>{
 const course={title:'English',price_currency:'UZS',payment_period:'month',price_min:500000,price_max:500000,price_status:'confirmed',price_source:'catalog',price_checked_at:'2026-12-01'}
 const prefs={subject:'English',max:'900000',period:'month'}
 assert.equal(matchScore(course,prefs).score,100)
 for(const change of [{payment_period:'course'},{price_max:null},{price_max:1000000},{price_currency:'USD'}]){
   const result=matchScore({...course,...change},prefs)
   assert.equal(result.score,null)
   assert.equal(result.limited,true)
 }
 assert.ok(matchScore({...course,price_min:950000,price_max:950000},prefs).score<100)
})
