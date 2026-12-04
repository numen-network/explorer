'use client'

import {useMemo} from 'react'
import {AmountCell} from '@/components/AmountCell'
import ContractLabel from '@/components/ContractLabel'
import {columnsFor, DataTable} from '@/components/DataTable'
import HelpTip from '@/components/HelpTip'
import ShareBar from '@/components/ShareBar'
import type {ChainProps} from '@/lib/chain'
import type {ContractRankRow, ContractTab} from '@/lib/contractRankings'
import {fmtInt} from '@/lib/format'

const CALLS_TIP = 'Number of times this smart contract is directly called for transactions'
const CALLERS_PCT_TIP = 'Share of total calling accounts; one account can call multiple contracts so shares may sum above 100%'

const EMPTY_TEXT: Record<ContractTab, {windowed: string; all: string}> = {
    calls: {windowed: 'No contract calls in this window.', all: 'No contract calls yet.'},
    callers: {windowed: 'No calling accounts in this window.', all: 'No calling accounts yet.'},
    fees: {windowed: 'No contract fees in this window.', all: 'No contract fees yet.'},
    gas: {windowed: 'No contract gas used in this window.', all: 'No contract gas used yet.'},
}

const col = columnsFor<ContractRankRow>()

export function ContractRankTable({
    rows,
    first,
    tab,
    totalCalls,
    totalCallers,
    totalFees,
    totalGasUsed,
    windowed,
    chain,
}: {
    rows: ContractRankRow[]
    first: number
    tab: ContractTab
    totalCalls: number
    totalCallers: number
    totalFees: string
    totalGasUsed: string
    windowed: boolean
    chain: ChainProps
}) {
    const columns = useMemo(() => {
        const calls = col.display({
            id: 'calls',
            header: () => (
                <>
                    Calls
                    <HelpTip text={CALLS_TIP} />
                </>
            ),
            meta: {align: 'right', cellClassName: 'font-mono'},
            cell: ({row}) => fmtInt(row.original.calls),
        })
        const callers = col.display({
            id: 'callers',
            header: 'Calling Accounts',
            meta: {align: 'right', cellClassName: 'font-mono'},
            cell: ({row}) => fmtInt(row.original.callers),
        })
        const fees = col.display({
            id: 'fees',
            header: 'Fees',
            meta: {align: 'right', cellClassName: 'font-mono'},
            cell: ({row}) => <AmountCell planck={row.original.fees} chain={chain} />,
        })
        const gas = col.display({
            id: 'gas',
            header: 'Gas Used',
            meta: {align: 'right', cellClassName: 'font-mono'},
            cell: ({row}) => fmtInt(row.original.gasUsed),
        })
        const percentage = col.display({
            id: 'percentage',
            header: () =>
                tab === 'callers' ? (
                    <>
                        Percentage
                        <HelpTip text={CALLERS_PCT_TIP} />
                    </>
                ) : (
                    'Percentage'
                ),
            meta: {align: 'right'},
            cell: ({row}) => {
                switch (tab) {
                    case 'calls':
                        return <ShareBar part={String(row.original.calls)} whole={String(totalCalls)} />
                    case 'callers':
                        return <ShareBar part={String(row.original.callers)} whole={String(totalCallers)} />
                    case 'fees':
                        return <ShareBar part={row.original.fees} whole={totalFees} />
                    case 'gas':
                        return <ShareBar part={row.original.gasUsed} whole={totalGasUsed} />
                }
            },
        })
        let metrics
        switch (tab) {
            case 'calls':
                metrics = [calls, percentage, callers, fees, gas]
                break
            case 'callers':
                metrics = [callers, percentage, calls, fees, gas]
                break
            case 'fees':
                metrics = [fees, percentage, calls, callers, gas]
                break
            case 'gas':
                metrics = [gas, percentage, calls, callers, fees]
                break
        }
        return col.columns([
            col.display({id: 'rank', header: '#', meta: {cellClassName: 'font-mono text-muted-foreground'}, cell: ({row}) => fmtInt(first + row.index)}),
            col.display({
                id: 'contract',
                header: 'Contract',
                meta: {className: 'w-full'},
                cell: ({row}) => <ContractLabel address={row.original.id} token={row.original.token} chain={chain} full />,
            }),
            ...metrics,
        ])
    }, [chain, first, tab, totalCallers, totalCalls, totalFees, totalGasUsed])

    const empty = windowed ? EMPTY_TEXT[tab].windowed : EMPTY_TEXT[tab].all
    return <DataTable columns={columns} rows={rows} empty={empty} getRowId={r => r.id} />
}
