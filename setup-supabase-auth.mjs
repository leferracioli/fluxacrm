import { createClient } from '@supabase/supabase-js'

const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL
const serviceRoleKey = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY
const email = 'leferracioli@gmail.com'
const orgId = '00000000-0000-0000-0000-000000000001'

if (!supabaseUrl || !serviceRoleKey) {
  console.error('Faltam SUPABASE_URL (ou VITE_SUPABASE_URL) e SUPABASE_SECRET_KEY (ou a legacy SUPABASE_SERVICE_ROLE_KEY) no .env local. Nenhum valor de chave será exibido.')
  process.exit(1)
}

const fs = await import('node:fs')
function setEnvValues(file, values, template) {
  const source = fs.existsSync(file)
    ? fs.readFileSync(file, 'utf8')
    : (template && fs.existsSync(template) ? fs.readFileSync(template, 'utf8') : '')
  const lines = source.split(/\r?\n/)
  for (const [key, value] of Object.entries(values)) {
    const index = lines.findIndex((line) => new RegExp(`^\\s*${key}\\s*=`).test(line))
    if (index < 0) lines.push(`${key}=${value}`)
    else lines[index] = `${key}=${value}`
  }
  fs.writeFileSync(file, `${lines.join('\n').replace(/\n*$/, '')}\n`, 'utf8')
}

setEnvValues('.env', { VITE_WHATSAPP_SERVICE_URL: 'http://127.0.0.1:3003' })
setEnvValues('whatsapp-service/.env', {
  HOST: '127.0.0.1',
  PORT: '3003',
  CORS_ORIGINS: 'http://127.0.0.1:3002,http://localhost:3002',
}, 'whatsapp-service/.env.example')

const admin = createClient(supabaseUrl, serviceRoleKey, {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
})

const { data: listed, error: listError } = await admin.auth.admin.listUsers({ page: 1, perPage: 100 })
if (listError) {
  const keyKind = serviceRoleKey.startsWith('sb_secret_')
    ? 'secret'
    : serviceRoleKey.startsWith('eyJ')
      ? 'legacy-jwt'
      : serviceRoleKey.startsWith('sb_publishable_')
        ? 'publishable-public'
        : 'other'
  console.error(`Consulta Auth falhou (project_url_match=${supabaseUrl.includes('tmzupzmeljmtoaenvtwo')}, key_type=${keyKind}, error=${listError.name || 'unknown'}, http=${listError.status ?? 'n/a'}, code=${listError.code || 'n/a'}). Nenhum segredo foi exibido.`)
  process.exit(1)
}

let user = listed.users.find((candidate) => candidate.email?.toLowerCase() === email.toLowerCase())
let invitationSent = false

if (!user) {
  const { data: inviteData, error: inviteError } = await admin.auth.admin.inviteUserByEmail(email)
  if (inviteError || !inviteData.user) {
    console.error(`Não foi possível enviar o convite Auth (${inviteError?.code || 'erro'}).`)
    process.exit(1)
  }
  user = inviteData.user
  invitationSent = true
}

const appMetadata = { ...(user.app_metadata || {}), org_id: orgId }
const { error: updateError } = await admin.auth.admin.updateUserById(user.id, { app_metadata: appMetadata })
if (updateError) {
  console.error(`A conta foi localizada/convidada, mas não foi possível atribuir org_id (${updateError.code || 'erro'}).`)
  process.exit(1)
}

console.log(invitationSent
  ? 'Convite enviado para o e-mail configurado; org_id atribuído. A usuária deve aceitar o convite e definir uma senha própria.'
  : 'Usuário Auth existente atualizado com o org_id correto; nenhum novo convite foi enviado.')
console.log('Portas locais configuradas: CRM 3002 e Baileys 3003. Reinicie o Vite e o microserviço para aplicar.')
