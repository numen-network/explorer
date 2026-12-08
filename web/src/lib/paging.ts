export const PAGE_SIZES = [10, 20, 50, 100]
export const MAX_LIST_ROWS = 10_000

export interface Paging {
    page: number
    size: number
    offset: number
}

export function paging(sp: Record<string, string | string[] | undefined>, maxRows = MAX_LIST_ROWS): Paging {
    const wanted = Number(sp.size)
    const size = PAGE_SIZES.includes(wanted) ? wanted : 20
    const raw = Math.max(1, Math.floor(Number(sp.page) || 1))
    const maxPage = Number.isFinite(maxRows) ? Math.max(1, Math.ceil(maxRows / size)) : Infinity
    const page = Math.min(raw, maxPage)
    return {page, size, offset: (page - 1) * size}
}
