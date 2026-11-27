// @vitest-environment node
import { DatabaseSync } from 'node:sqlite'
import { webcrypto } from 'node:crypto'
import { type DB, type Env, handle, type Stmt } from './app'
import { totpAt } from './crypto'

/** Adaptador mínimo do D1 sobre SQLite em memória (mesma semântica usada pelo servidor). */
function memoryD1(): DB & { raw: DatabaseSync } {
  const raw = new DatabaseSync(':memory:')
  const stmt = (sql: string, args: unknown[] = []): Stmt => ({
    bind: (...v: unknown[]) => stmt(sql, v),
    first: async <T>() => (raw.prepare(sql).get(...(args as any[])) as T) ?? null,
    all: async <T>() => ({ results: raw.prepare(sql).all(...(args as any[])) as T[] }),
    run: async () => {
      const r = raw.prepare(sql).run(...(args as any[]))
      return { meta: { changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid) } }
    },
  })
  return {
    raw,
    prepare: (sql) => stmt(sql),
    batch: async (stmts) => Promise.all(stmts.map((s) => s.run())),
  }
}

async function pbkdf2(password: string, saltHex: string) {
  const k = await webcrypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits'])
  const salt = Uint8Array.from(saltHex.match(/../g)!.map((h) => parseInt(h, 16)))
  // poucas iterações no teste: o servidor só valida o formato da chave derivada
  const bits = await webcrypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 1000 }, k, 256)
  return Buffer.from(bits).toString('hex')
}

class Client {
  jar = new Map<string, string>()
  constructor(public env: Env) {}
  async req(method: string, path: string, body?: unknown, extra: Record<string, string> = {}) {
    const headers: Record<string, string> = { 'cf-connecting-ip': '10.0.0.1', ...extra }
    if (this.jar.size) headers.cookie = [...this.jar].map(([k, v]) => `${k}=${v}`).join('; ')
    if (method !== 'GET' && this.jar.get('marx_csrf') && !('x-csrf-token' in extra)) headers['x-csrf-token'] = this.jar.get('marx_csrf')!
    if (body !== undefined) headers['content-type'] = 'application/json'
    const r = await handle(new Request(`https://iamarx.com.br${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }), this.env)
    for (const c of r.headers.getSetCookie()) {
      const [kv] = c.split(';')
      const [k, v] = kv.split('=')
      if (/Max-Age=0/.test(c)) this.jar.delete(k)
      else this.jar.set(k, v)
    }
    return { status: r.status, body: (await r.json()) as any, headers: r.headers }
  }
  async keyFor(email: string, password: string) {
    const { body } = await this.req('POST', '/api/auth/salt', { email })
    return pbkdf2(password, body.salt)
  }
  async login(email: string, password: string) {
    return this.req('POST', '/api/auth/login', { email, key: await this.keyFor(email, password) })
  }
}

const SETUP = 'codigo-de-configuracao-123'
let env: Env
let db: ReturnType<typeof memoryD1>

async function client() {
  const c = new Client(env)
  await c.req('GET', '/api/auth/csrf')
  return c
}

async function setupAdmin() {
  const c = await client()
  const r = await c.req('POST', '/api/setup', { token: SETUP, email: 'Admin@Marx.local', name: 'Admin', key: await c.keyFor('admin@marx.local', 'SenhaForte123') })
  expect(r.status).toBe(200)
  return c
}

beforeEach(() => {
  db = memoryD1()
  env = { DB: db, SECRET_KEY: 'k'.repeat(48), SETUP_TOKEN: SETUP, LOGIN_MAX_ATTEMPTS: '3' }
})

describe('servidor de login', () => {
  it('guarda só usuários e os mapas ERB de link curto (nenhuma rota de dados investigativos)', async () => {
    const c = await setupAdmin()
    const tables = db.raw
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'")
      .all()
      .map((r: any) => r.name)
    // erb_maps guarda apenas o conteúdo (já comprimido) de um link do Mapas ERB público, criado
    // sob demanda no botão "Gerar link curto". Nenhuma tabela de casos/arquivos/eventos.
    expect(new Set(tables)).toEqual(new Set(['users', 'reset_tokens', 'login_failures', 'erb_maps']))
    await c.login('admin@marx.local', 'SenhaForte123')
    for (const p of ['/api/cases', '/api/files', '/api/events', '/api/reports', '/api/upload']) expect((await c.req('POST', p, {})).status).toBe(404)
    expect(db.raw.prepare('SELECT pw FROM users').get()).not.toHaveProperty('pw', expect.stringMatching(/SenhaForte/))
  })

  it('Mapas ERB: link curto guarda e recupera o conteúdo (público, sem login)', async () => {
    await setupAdmin()
    const c = new Client(env)
    const created = await c.req('POST', '/api/erb', { data: 'z1.exemplo-de-conteudo' }, { 'x-csrf-token': 'erb' })
    expect(created.status).toBe(200)
    const id = created.body.id as string
    expect(id).toMatch(/^[A-Za-z0-9]{6,16}$/)
    const got = await c.req('GET', `/api/erb/${id}`)
    expect(got.status).toBe(200)
    expect(got.body.data).toBe('z1.exemplo-de-conteudo')
    expect((await c.req('GET', '/api/erb/naoexiste123')).status).toBe(404)
  })

  it('Mapas ERB: aceita mapa grande (extrato de meses) e recusa o que passa do teto', async () => {
    await setupAdmin()
    const c = new Client(env)
    // ~400 KB: antes era bloqueado pelo limite de 16 KB; agora passa
    const big = await c.req('POST', '/api/erb', { data: `z1.${'a'.repeat(400_000)}` }, { 'x-csrf-token': 'erb' })
    expect(big.status).toBe(200)
    expect((await c.req('GET', `/api/erb/${big.body.id}`)).body.data.length).toBe(400_003)
    // acima do teto (~1,5 MB) é recusado
    const huge = await c.req('POST', '/api/erb', { data: `z1.${'a'.repeat(1_600_000)}` }, { 'x-csrf-token': 'erb' })
    expect(huge.status).toBe(413)
  })

  it('Geocodificação: proxy do endereço devolve os resultados do serviço de mapas', async () => {
    await setupAdmin()
    const c = new Client(env)
    const fetchMock = vi.fn(
      async () =>
        new Response(
          JSON.stringify([
            // rua sem número (menos preciso) vem primeiro na resposta do serviço…
            { display_name: 'Rua Vergueiro, Vila Mariana, São Paulo', lat: '-23.57', lon: '-46.64', type: 'road', importance: 0.5, address: { road: 'Rua Vergueiro', city: 'São Paulo', state: 'SP' } },
            // …mas o endereço com número exato deve ser priorizado
            { display_name: 'Rua Vergueiro, 1571, Vila Mariana, São Paulo', lat: '-23.5762', lon: '-46.6404', type: 'house', importance: 0.4, address: { house_number: '1571', road: 'Rua Vergueiro', suburb: 'Vila Mariana', city: 'São Paulo', state: 'SP' } },
          ]),
          { status: 200 },
        ),
    )
    vi.stubGlobal('fetch', fetchMock)
    try {
      const r = await c.req('GET', '/api/geocode?q=rua%20vergueiro%201571')
      expect(r.status).toBe(200)
      // usou a busca estruturada com o número no campo street (aciona a localização do número exato)
      const url = String(fetchMock.mock.calls[0][0])
      expect(url).toContain('street=')
      expect(decodeURIComponent(url)).toContain('1571')
      // o resultado com número exato foi ordenado em primeiro e marcado como preciso
      expect(r.body.hits[0]).toMatchObject({ precise: true, lat: -23.5762, lon: -46.6404 })
      expect(r.body.hits[0].label).toContain('1571')
      // nome padrão do ponto: rua e número
      expect(r.body.hits[0].name).toBe('Rua Vergueiro, 1571')
      expect(fetchMock).toHaveBeenCalledOnce()
      // valida o tamanho do termo
      expect((await c.req('GET', '/api/geocode?q=ab')).status).toBe(400)
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('funciona sem o cookie anti-CSRF (celular que não o guardou)', async () => {
    const c = new Client(env) // sem buscar /api/auth/csrf
    const r = await c.req('POST', '/api/auth/salt', { email: 'a@b.c' }, { 'x-csrf-token': 'marx', origin: 'https://iamarx.com.br', 'sec-fetch-site': 'same-origin' })
    expect(r.status).toBe(200)
  })

  it('primeiro acesso exige o código e só funciona uma vez', async () => {
    const c = await client()
    expect((await c.req('GET', '/api/setup')).body).toEqual({ needed: true, token_configured: true })
    const k = await c.keyFor('a@b.c', 'SenhaForte123')
    expect((await c.req('POST', '/api/setup', { token: 'errado', email: 'a@b.c', name: 'A', key: k })).status).toBe(403)
    expect((await c.req('POST', '/api/setup', { token: SETUP, email: 'a@b.c', name: 'A', key: k })).status).toBe(200)
    expect((await c.req('POST', '/api/setup', { token: SETUP, email: 'x@b.c', name: 'X', key: k })).status).toBe(409)
    expect((await c.req('GET', '/api/setup')).body.needed).toBe(false)
  })

  it('login, sessão, CSRF e logout com Clear-Site-Data', async () => {
    await setupAdmin()
    const c = await client()
    expect((await c.req('GET', '/api/auth/me')).status).toBe(401)
    expect((await c.login('admin@marx.local', 'errada000000')).status).toBe(401)
    const ok = await c.login('ADMIN@marx.local', 'SenhaForte123')
    expect(ok.status).toBe(200)
    expect(ok.headers.getSetCookie().join()).toMatch(/marx_session=.*HttpOnly.*Secure|marx_session=.*Secure.*HttpOnly/)
    const me = await c.req('GET', '/api/auth/me')
    expect(me.body).toMatchObject({ email: 'admin@marx.local', role: 'admin', idle_minutes: 180 })
    expect(me.headers.get('cache-control')).toBe('no-store')
    // requisições forjadas por outro site são bloqueadas
    expect((await c.req('POST', '/api/auth/logout', {}, { 'x-csrf-token': 'x', origin: 'https://site-malicioso.com' })).status).toBe(403)
    expect((await c.req('POST', '/api/auth/logout', {}, { 'x-csrf-token': 'x', 'sec-fetch-site': 'cross-site' })).status).toBe(403)
    const semCabecalho = await handle(
      new Request('https://iamarx.com.br/api/auth/logout', { method: 'POST', headers: { cookie: [...c.jar].map(([k, v]) => `${k}=${v}`).join('; ') } }),
      env,
    )
    expect(semCabecalho.status).toBe(403)
    // mesmo site, sem depender do cookie anti-CSRF
    expect((await c.req('GET', '/api/auth/me')).status).toBe(200)
    const out = await c.req('POST', '/api/auth/logout', {})
    expect(out.headers.get('clear-site-data')).toContain('storage')
    expect((await c.req('GET', '/api/auth/me')).status).toBe(401)
  })

  it('sal igual para e-mail existente ou não (não revela contas)', async () => {
    await setupAdmin()
    const c = await client()
    const a = (await c.req('POST', '/api/auth/salt', { email: 'admin@marx.local' })).body.salt
    const b = (await c.req('POST', '/api/auth/salt', { email: 'ninguem@marx.local' })).body.salt
    expect(a).toMatch(/^[0-9a-f]{64}$/)
    expect(b).toMatch(/^[0-9a-f]{64}$/)
    expect(a).not.toBe(b)
  })

  it('bloqueia a conta após tentativas erradas', async () => {
    await setupAdmin()
    const c = await client()
    for (let i = 0; i < 3; i++) expect((await c.login('admin@marx.local', 'errada000000')).status).toBe(401)
    expect((await c.login('admin@marx.local', 'SenhaForte123')).status).toBe(423)
  })

  it('sessão expira por inatividade', async () => {
    await setupAdmin()
    const c = await client()
    await c.login('admin@marx.local', 'SenhaForte123')
    vi.useFakeTimers({ now: Date.now() + 181 * 60_000, toFake: ['Date'] })
    try {
      expect((await c.req('GET', '/api/auth/me')).status).toBe(401)
    } finally {
      vi.useRealTimers()
    }
  })

  it('administração de usuários, ativação por link e escalada de privilégio', async () => {
    const admin = await setupAdmin()
    await admin.login('admin@marx.local', 'SenhaForte123')
    const cr = await admin.req('POST', '/api/admin/users', { email: 'ana@marx.local', name: 'Ana', role: 'user', can_export: false })
    expect(cr.status).toBe(200)
    const token = new URL(cr.body.activation_link).searchParams.get('token')!
    const u = await client()
    expect((await u.login('ana@marx.local', 'qualquer12345')).status).toBe(401)
    const info = await u.req('POST', '/api/auth/password/reset-info', { token })
    expect(info.body.email).toBe('ana@marx.local')
    expect((await u.req('POST', '/api/auth/password/reset', { token, key: await pbkdf2('SenhaDaAna123', info.body.salt) })).status).toBe(200)
    expect((await u.req('POST', '/api/auth/password/reset', { token, key: await pbkdf2('Outra1234567', info.body.salt) })).status).toBe(400)
    expect((await u.login('ana@marx.local', 'SenhaDaAna123')).body.user).toMatchObject({ role: 'user', can_export: false })
    expect((await u.req('GET', '/api/admin/users')).status).toBe(403)
    expect((await u.req('PATCH', `/api/admin/users/${cr.body.user.id}`, { role: 'admin' })).status).toBe(403)
    // desativar encerra a sessão
    expect((await admin.req('PATCH', `/api/admin/users/${cr.body.user.id}`, { is_active: false })).status).toBe(200)
    expect((await u.req('GET', '/api/auth/me')).status).toBe(401)
    expect((await admin.req('PATCH', '/api/admin/users/1', { role: 'user' })).status).toBe(400)
    expect((await admin.req('DELETE', `/api/admin/users/${cr.body.user.id}`)).status).toBe(200)
    expect((await admin.req('GET', '/api/admin/users')).body).toHaveLength(1)
  })

  it('cadastro pela própria pessoa fica aguardando liberação do administrador', async () => {
    const pub = await client()
    expect((await pub.req('POST', '/api/auth/register', { email: 'x@y.com', name: 'X', key: await pub.keyFor('x@y.com', 'SenhaDoBeto1234') })).status).toBe(409) // sem administrador ainda
    const admin = await setupAdmin()
    await admin.login('admin@marx.local', 'SenhaForte123')
    const r = await pub.req('POST', '/api/auth/register', { email: 'Beto@Gmail.com', name: 'Beto', key: await pub.keyFor('beto@gmail.com', 'SenhaDoBeto1234') })
    expect(r.status).toBe(200)
    // e-mail já existente: mesma resposta, sem criar outra conta
    expect((await pub.req('POST', '/api/auth/register', { email: 'admin@marx.local', name: 'Intruso', key: await pub.keyFor('admin@marx.local', 'Outra12345678') })).status).toBe(
      200,
    )
    expect((await pub.login('beto@gmail.com', 'SenhaDoBeto1234')).body.detail ?? '').toMatch(/aguardando liberação/)
    expect((await pub.login('beto@gmail.com', 'SenhaErrada12345')).status).toBe(401)
    const users = (await admin.req('GET', '/api/admin/users')).body
    expect(users).toHaveLength(2)
    const beto = users.find((u: any) => u.email === 'beto@gmail.com')
    expect(beto).toMatchObject({ is_active: false, role: 'user' })
    expect((await admin.req('PATCH', `/api/admin/users/${beto.id}`, { is_active: true })).status).toBe(200)
    expect((await pub.login('beto@gmail.com', 'SenhaDoBeto1234')).status).toBe(200)
    expect((await pub.req('POST', '/api/auth/register', { email: 'sem-arroba', name: 'X', key: 'a'.repeat(64) })).status).toBe(422)
  })

  it('verificação em duas etapas', async () => {
    const c = await setupAdmin()
    await c.login('admin@marx.local', 'SenhaForte123')
    const s = await c.req('POST', '/api/auth/mfa/setup', {})
    const code = await totpAt(s.body.secret, Math.floor(Date.now() / 30000))
    expect((await c.req('POST', '/api/auth/mfa/enable', { code })).status).toBe(200)
    const d = await client()
    const r = await d.login('admin@marx.local', 'SenhaForte123')
    expect(r.body.mfa_required).toBe(true)
    expect((await d.req('GET', '/api/auth/me')).status).toBe(401)
    expect((await d.req('POST', '/api/auth/mfa', { code: '000000' })).status).toBe(401)
    expect((await d.req('POST', '/api/auth/mfa', { code: await totpAt(s.body.secret, Math.floor(Date.now() / 30000)) })).status).toBe(200)
    expect((await d.req('GET', '/api/auth/me')).status).toBe(200)
  })

  it('TOTP confere com o vetor da RFC 6238', async () => {
    // segredo ASCII "12345678901234567890" em base32; T = 59 s → contador 1
    expect(await totpAt('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ', 1, 8)).toBe('94287082')
  })

  it('troca de senha e conferência para desbloquear a tela', async () => {
    const c = await setupAdmin()
    await c.login('admin@marx.local', 'SenhaForte123')
    const cur = await c.keyFor('admin@marx.local', 'SenhaForte123')
    expect((await c.req('POST', '/api/auth/verify', { key: cur })).status).toBe(200)
    expect((await c.req('POST', '/api/auth/password/change', { current: cur, new: await c.keyFor('admin@marx.local', 'NovaSenha98765') })).status).toBe(200)
    expect((await c.req('GET', '/api/auth/me')).status).toBe(200)
    expect((await (await client()).login('admin@marx.local', 'NovaSenha98765')).status).toBe(200)
  })

  it('rejeita corpo grande e chave fora do formato', async () => {
    await setupAdmin()
    const c = await client()
    expect((await c.req('POST', '/api/auth/login', { email: 'a@b.c', key: 'x'.repeat(20000) })).status).toBe(413)
    expect((await c.req('POST', '/api/auth/login', { email: 'admin@marx.local', key: 'SenhaForte123' })).status).toBe(422)
  })
})
