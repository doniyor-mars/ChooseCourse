// Server-side tool only. No config dumps, request bodies or provider errors in logs.
import {readFile} from 'node:fs/promises'
import {argv,env} from 'node:process'
import {pathToFileURL} from 'node:url'

export async function emailSettings() {
  const html=(await readFile(new URL('../supabase/templates/email-otp.html',import.meta.url),'utf8')).trim()
  if (html.match(/{{.*?}}/g)?.length!==1 || !html.includes('{{ .Token }}') || /href\s*=|https?:|ConfirmationURL/i.test(html)) {
    throw Error('Invalid email template')
  }
  return {
    mailer_otp_length:6,
    mailer_subjects_confirmation:'Код ChooseCourse',
    mailer_subjects_magic_link:'Код ChooseCourse',
    mailer_templates_confirmation_content:html,
    mailer_templates_magic_link_content:html,
  }
}

export async function syncEmail({url,token,apply=false,request=fetch}) {
  const settings=await emailSettings()
  if (!token) return 'offline'
  const ref=new URL(url).origin.match(/^https:\/\/([a-z0-9]{20})\.supabase\.co$/)?.[1]
  if (!ref) throw Error('Invalid project')
  async function config(method='GET') {
    const response=await request('https://api.supabase.com/v1/projects/'+ref+'/config/auth',{
      method,redirect:'error',signal:AbortSignal.timeout(12000),
      headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
      body:method==='PATCH'?JSON.stringify(settings):undefined,
    })
    if (!response.ok) throw Error('Management API unavailable')
    if (method==='GET') return response.json()
  }
  const matches=current=>Object.entries(settings).every(([k,v])=>current[k]===v)
  const current=await config()
  if (current.mailer_autoconfirm!==false || current.hook_send_email_enabled) return 'blocked'
  if (matches(current)) return 'verified'
  if (!apply) return 'different'
  await config('PATCH')
  return matches(await config())?'verified':'different'
}

if (argv[1] && import.meta.url===pathToFileURL(argv[1]).href) {
  try {
    const state=await syncEmail({url:env.VITE_SUPABASE_URL,token:env.SUPABASE_ACCESS_TOKEN,apply:argv.length===3 && argv[2]==='--apply'})
    console.log({
      offline:'Локальный шаблон корректен. Для проверки Supabase нужен SUPABASE_ACCESS_TOKEN.',
      blocked:'Проверьте Confirm email и Send Email Hook в Dashboard. Изменений нет.',
      different:'Параметры Supabase отличаются от локальной конфигурации.',
      verified:'Оба шаблона, темы и длина кода совпадают. Доставка не проверялась.',
    }[state])
    process.exitCode=state==='verified'?0:state==='offline'?2:1
  } catch {
    console.error('Сверка не завершена. Проверьте шаблон, адрес проекта, права и доступность Management API.')
    process.exitCode=1
  }
}
