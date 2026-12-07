import {redirect} from 'next/navigation'

export const dynamic = 'force-dynamic'

function pick(sp: Record<string, string | string[] | undefined>, ...keys: string[]) {
    const q = new URLSearchParams()
    for (const k of keys) {
        const v = sp[k]
        if (typeof v === 'string' && v) q.set(k, v)
    }
    return q
}

const to = (base: string, q: URLSearchParams) => (q.size ? `${base}?${q}` : base)

export default async function PeopleRedirectPage(props: PageProps<'/people'>) {
    const sp = await props.searchParams
    const tab = typeof sp.tab === 'string' ? sp.tab : ''
    switch (tab) {
        case 'usernames':
            redirect(to('/usernames', pick(sp, 'status', 'suffix', 'q', 'page', 'size')))
        case 'authorities': {
            const q = pick(sp, 'q', 'page', 'size')
            q.set('tab', 'authorities')
            redirect(to('/usernames', q))
        }
        case 'pending':
        case 'registrars': {
            const q = pick(sp, 'page', 'size')
            q.set('tab', tab)
            redirect(to('/identity', q))
        }
        default:
            redirect(to('/identity', pick(sp, 'q', 'page', 'size')))
    }
}
