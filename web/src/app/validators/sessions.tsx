import Pager from '@/components/Pager'
import ValidatorTableFrame from '@/components/ValidatorTableFrame'
import type {ChainProps, DbHead} from '@/lib/chain'
import {datedOrGenesis} from '@/lib/config'
import {sessionsPage} from '@/lib/gql'
import {paging} from '@/lib/paging'
import {firstRewardRuntime} from '@/lib/runtime'
import {SessionsTable} from './table'

type SearchParams = Record<string, string | string[] | undefined>

export default async function ValidatorSessions({sp, chain, head, total}: {sp: SearchParams; chain: ChainProps; head: DbHead; total: number}) {
    const pg = paging(sp)
    const data = await sessionsPage(pg.size, pg.offset, head.height)
    return (
        <>
            <ValidatorTableFrame>
                <SessionsTable rows={data.sessions.map(s => ({...s, timestamp: datedOrGenesis(s.timestamp, s.startBlock, chain.evmChainId)}))} head={head.height} length={chain.sessionLength} chain={chain} rewardsFrom={firstRewardRuntime(head.specVersion)?.firstBlock} />
            </ValidatorTableFrame>
            <Pager paging={pg} total={total} href="/validators?tab=sessions" />
        </>
    )
}
