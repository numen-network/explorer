import TokenTransfersPanel from '@/components/TokenTransfersPanel'
import {tabHref, type TabCtx} from './shared'

export default async function TokenTransfers({addr, evm, sp}: TabCtx & {evm: string}) {
    return <TokenTransfersPanel evm={evm} sp={sp} href={({dir, hide}) => tabHref(addr, 'tokens', {dir, hide})} />
}
