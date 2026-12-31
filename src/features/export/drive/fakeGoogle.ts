import { DRIVE_SCOPE } from './config'

/**
 * Google จำลองสำหรับเทสต์: หน้าต่างเข้าสู่ระบบ (GIS) + Drive API v3 เท่าที่แอปเรียก
 * เก็บไฟล์จริงในหน่วยความจำ → เทสต์ดูได้ว่าใน Drive เหลืออะไร และจำลอง "อีกเครื่อง" ได้
 */
export interface FakeFile {
  id: string
  name: string
  mimeType: string
  appProperties: Record<string, string>
  content: string
  trashed: boolean
}

type SignIn = 'ok' | 'denied' | 'closed' | 'blocked' | 'noScope' | 'hang' | 'closedThenOk'

export class FakeGoogle {
  files: FakeFile[] = []
  account = { permissionId: 'acc-1', emailAddress: 'me@example.com' }
  signIn: SignIn = 'ok'
  /** ตอบผิดพลาดแทนผลจริง — คืน `undefined` = ทำงานปกติ */
  fail: (method: string, url: URL) => Response | Error | undefined = () => undefined
  popups: { prompt?: string; login_hint?: string }[] = []
  requests: { method: string; url: URL; auth: string | null }[] = []
  private token = 0
  private nextId = 0

  static error(status: number, reason: string): Response {
    return new Response(JSON.stringify({ error: { code: status, errors: [{ reason }] } }), { status })
  }

  install(): void {
    window.google = {
      accounts: {
        oauth2: {
          initTokenClient: (config) => ({
            requestAccessToken: () => {
              this.popups.push({ prompt: config.prompt, login_hint: config.login_hint })
              const how = this.signIn
              queueMicrotask(() => {
                if (how === 'hang') return
                if (how === 'blocked') return config.error_callback?.({ type: 'popup_failed_to_open' })
                if (how === 'closed') return config.error_callback?.({ type: 'popup_closed' })
                if (how === 'closedThenOk') config.error_callback?.({ type: 'popup_closed' })
                if (how === 'denied') return config.callback({ error: 'access_denied' })
                const succeed = () => config.callback({ access_token: `token-${++this.token}`, expires_in: 3599, scope: how === 'noScope' ? 'openid' : `openid ${DRIVE_SCOPE}` })
                if (how === 'closedThenOk') setTimeout(succeed, 50)
                else succeed()
              })
            },
          }),
        },
      },
    }
    vi.stubGlobal('fetch', (input: string, init?: RequestInit) => this.handle(input, init))
  }

  /** ไฟล์สำรองที่ยังไม่อยู่ในถังขยะ */
  get backups(): FakeFile[] {
    return this.files.filter((f) => f.appProperties.kind === 'backup' && !f.trashed)
  }

  add(content: object, appProperties: Record<string, string>): FakeFile {
    const file = { id: `file-${++this.nextId}`, name: 'other.json', mimeType: 'application/json', appProperties, content: JSON.stringify(content), trashed: false }
    this.files.push(file)
    return file
  }

  private async handle(input: string, init: RequestInit = {}): Promise<Response> {
    const url = new URL(input)
    const method = init.method ?? 'GET'
    this.requests.push({ method, url, auth: new Headers(init.headers).get('Authorization') })
    const failure = this.fail(method, url)
    if (failure instanceof Error) throw failure
    if (failure) return failure

    const id = /\/files\/([^/]+)$/.exec(url.pathname)?.[1]
    if (url.pathname.endsWith('/about')) return Response.json({ user: this.account })
    if (method === 'GET' && !id) {
      const kind = /key='kind' and value='(\w+)'/.exec(url.searchParams.get('q') ?? '')?.[1]
      return Response.json({ files: this.files.filter((f) => f.appProperties.kind === kind && !f.trashed).map(view) })
    }
    const found = this.files.find((f) => f.id === id && !f.trashed)
    if (id && !found) return FakeGoogle.error(404, 'notFound')
    if (method === 'GET') return new Response(found!.content)

    const { meta, content } = await readBody(init)
    if (found) {
      Object.assign(found, meta, content === undefined ? {} : { content })
      return Response.json(view(found))
    }
    const created = this.add({}, (meta.appProperties ?? {}) as Record<string, string>)
    Object.assign(created, meta, content === undefined ? {} : { content })
    return Response.json(view(created))
  }
}

const view = (f: FakeFile) => ({
  id: f.id, name: f.name, appProperties: f.appProperties, size: String(new TextEncoder().encode(f.content).length),
})

/** แยก multipart/related เป็น "ข้อมูลกำกับ" กับ "เนื้อไฟล์" */
async function readBody(init: RequestInit): Promise<{ meta: Record<string, unknown>; content?: string }> {
  if (typeof init.body === 'string') return { meta: JSON.parse(init.body) as Record<string, unknown> }
  const type = new Headers(init.headers).get('Content-Type') ?? ''
  const boundary = /boundary=(.+)$/.exec(type)?.[1]
  if (!type.startsWith('multipart/related') || !boundary) throw new Error(`unexpected body: ${type}`)
  const text = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(reader.error)
    reader.readAsText(init.body as Blob)
  })
  const parts = text.split(`--${boundary}`).slice(1, -1).map((p) => p.slice(p.indexOf('\r\n\r\n') + 4, -2))
  return { meta: JSON.parse(parts[0]) as Record<string, unknown>, content: parts[1] }
}
