import ApprovalsPanel from '@/components/ApprovalsPanel'
import type {TabCtx} from './shared'

export default async function Approvals({addr, evm, chain, sp}: TabCtx & {evm: string}) {
    return <ApprovalsPanel owner={evm} chain={chain} basePath={`/account/${addr}`} sp={sp} />
}
