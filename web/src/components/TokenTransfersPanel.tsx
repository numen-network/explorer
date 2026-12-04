import {FilterSwitch} from '@/components/FilterSwitch'
import Pager from '@/components/Pager'
import {DirectionFilter, directionOf, type Direction} from '@/components/pills'
import {TokenTransfersTable} from '@/components/TokenTransfersTable'
import {Card} from '@/components/ui/card'
import {EvmLabelsProvider} from '@/components/wellKnown'
import {uniqueEvmAddresses} from '@/lib/evmLabels'
import {evmLabels, tokenTransfersFor} from '@/lib/gql'
import {paging} from '@/lib/paging'

export interface TokenTransfersFilter {
    dir: Direction
    hide: '' | 'risky'
}

export const RISKY_TIP = 'When the switch is on, transactions suspected to be malicious attacks are hidden.'

export default async function TokenTransfersPanel({
    evm,
    sp,
    href,
}: {
    evm: string
    sp: Record<string, string | string[] | undefined>
    href: (filter: TokenTransfersFilter) => string
}) {
    const dir = directionOf(sp)
    const hide = sp.hide === 'risky' ? 'risky' : ''
    const pg = paging(sp)
    const {tokenTransfers, conn} = await tokenTransfersFor(evm, dir, !!hide, pg.size, pg.offset)
    const labels = await evmLabels(uniqueEvmAddresses(tokenTransfers.flatMap(t => [t.from, t.to])))

    return (
        <>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
                <DirectionFilter value={dir} href={d => href({dir: d, hide})} />
                <FilterSwitch label="Hide risky txns" tip={RISKY_TIP} checked={!!hide} href={href({dir, hide: hide ? '' : 'risky'})} />
            </div>
            <Card size="flush">
                <EvmLabelsProvider tokens={labels.tokens} contracts={labels.contracts}>
                    <TokenTransfersTable rows={tokenTransfers} evm={evm} filtered={!!dir || !!hide} />
                </EvmLabelsProvider>
            </Card>
            <Pager paging={pg} total={conn.totalCount} href={href({dir, hide})} />
        </>
    )
}
