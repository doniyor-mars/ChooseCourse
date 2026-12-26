import { language } from '../i18n.js'
import { labels } from './fields.js'
import { ages, formats } from './catalog.js'
const names = {
  draft: ['Черновик', 'Qoralama', 'Draft'],
  published: ['Опубликовано', 'Nashr qilingan', 'Published'],
  archived: ['В архиве', 'Arxivda', 'Archived'],
  verified: ['Проверено', 'Tasdiqlangan', 'Verified'],
  pending: ['На проверке', 'Tekshiruvda', 'Pending'],
  rejected: ['Отклонено', 'Rad etildi', 'Rejected'],
  suspended: ['Приостановлено', 'To‘xtatilgan', 'Suspended'],
  admin: ['Администратор', 'Administrator', 'Administrator'],
  moderator: ['Модератор', 'Moderator', 'Moderator'],
  owner: ['Владелец', 'Egasi', 'Owner'],
  student: ['Ученик', 'O‘quvchi', 'Student'],
  false: ['Нет', 'Yo‘q', 'No'],
  true: ['Да', 'Ha', 'Yes'],
  month: ['За месяц', 'Oyiga', 'Monthly'],
  week: ['За неделю', 'Haftasiga', 'Weekly'],
  course: ['За курс', 'Kurs uchun', 'Entire course'],
  lesson: ['За урок', 'Dars uchun', 'Per lesson'],
  confirmed: ['Подтверждено', 'Tasdiqlangan', 'Confirmed'],
  auto_found: ['Автоматически', 'Avtomatik', 'Automatic'],
  center_claimed: ['Со слов центра', 'Markaz ma’lumoti', 'Reported by center'],
  centers: ['Центры', 'Markazlar', 'Centers'],
  branches: ['Филиалы', 'Filiallar', 'Branches'],
  categories: ['Категории', 'Toifalar', 'Categories'],
  districts: ['Районы', 'Tumanlar', 'Districts'],
  courses: ['Курсы', 'Kurslar', 'Courses'],
  user_id: ['Пользователь', 'Foydalanuvchi', 'User'],
  first_name: ['Имя', 'Ism', 'First name'],
  last_name: ['Фамилия', 'Familiya', 'Last name'],
  created_at: ['Создано', 'Yaratilgan', 'Created'],
  role: ['Роль', 'Rol', 'Role'],
  body: ['Текст', 'Matn', 'Text'],
  seen: ['Прочитано', 'O‘qildi', 'Read'],
  proof: ['Основание', 'Asos', 'Evidence'],
  reason: ['Причина', 'Sabab', 'Reason'],
  status: ['Статус', 'Holat', 'Status'],
  preferred: ['Время связи', 'Qulay vaqt', 'Preferred time'],
  note: ['Комментарий', 'Izoh', 'Comment'],
  kind: ['Тип', 'Tur', 'Type'],
  actor: ['Автор', 'Muallif', 'Author'],
  entity: ['Раздел', 'Bo‘lim', 'Entity'],
  record_id: ['Запись', 'Yozuv', 'Record'],
  previous: ['До', 'Oldin', 'Before'],
  current_value: ['После', 'Keyin', 'After'],
  operation: ['Действие', 'Amal', 'Operation'],
  query: ['Запрос', 'So‘rov', 'Query'],
  results_count: ['Результатов', 'Natijalar', 'Results'],
  fresh_days: ['Срок актуальности, дней', 'Amal muddati, kun', 'Fresh for, days'],
  stale_days: ['Срок устаревания, дней', 'Eskirish muddati, kun', 'Stale after, days'],
  enroll: ['Запись', 'Yozilish', 'Enrollment'],
  contact: ['Связаться', 'Bog‘lanish', 'Contact'],
  new: ['Новая', 'Yangi', 'New'],
  processing: ['В обработке', 'Jarayonda', 'Processing'],
  contacted: ['Связались', 'Bog‘lanildi', 'Contacted'],
  trial: ['Пробный урок', 'Sinov darsi', 'Trial lesson'],
  enrolled: ['Зачислен', 'Qabul qilindi', 'Enrolled'],
  cancelled: ['Отменена', 'Bekor qilindi', 'Cancelled'],
  lowest: [
    'Самая низкая стартовая цена среди выбранных',
    'Tanlanganlar orasida eng past boshlang‘ich narx',
    'Lowest starting price among selected courses',
  ],
  best: [
    'Самая высокая внешняя оценка среди выбранных',
    'Tanlanganlar orasida eng yuqori tashqi baho',
    'Highest external rating among selected courses',
  ],
  budgetMatch: ['В пределах бюджета', 'Byudjetga mos', 'Within budget'],
}
const index = { ru: 0, uz: 1, en: 2 }[language]
export const caption = (key) => names[key]?.[index] ?? formats[key] ?? ages[key] ?? labels[key] ?? key
export function translatedNotice(text) {
  if (text.startsWith('Цена изменилась · '))
    return (
      ['Цена изменилась', 'Narx o‘zgardi', 'Price changed'][index] +
      ' · ' +
      text.slice('Цена изменилась · '.length)
    )
  const parts = text.split(' · ')
  return parts.map((v) => (Object.hasOwn(names, v) ? caption(v) : v)).join(' · ')
}
