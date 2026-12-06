import {ACCENT, GREEN, SUPPORT, WARN} from '@/lib/chartColors'
import {fmtPct} from '@/lib/format'

export interface DistributionSlice {
    key: string
    label: string
    count: number
    share: string
    color: string
}

export interface TransferDistributionInput {
    native: number
    erc20: number
    erc721: number
    erc1155: number
}

export interface TransferDistributionSlice extends DistributionSlice {
    key: 'native' | 'erc20' | 'erc721' | 'erc1155'
}

export interface TransferDistribution {
    total: number
    items: TransferDistributionSlice[]
}

export function buildTransferDistribution(input: TransferDistributionInput, symbol: string): TransferDistribution {
    const total = input.native + input.erc20 + input.erc721 + input.erc1155
    if (total <= 0) return {total: 0, items: []}
    const whole = BigInt(total)
    const items: TransferDistributionSlice[] = [
        {key: 'native' as const, label: `${symbol} Transfers`, count: input.native, share: fmtPct(BigInt(input.native), whole), color: ACCENT},
        {key: 'erc20' as const, label: 'ERC20 Transfers', count: input.erc20, share: fmtPct(BigInt(input.erc20), whole), color: GREEN},
        {key: 'erc721' as const, label: 'ERC721 Transfers', count: input.erc721, share: fmtPct(BigInt(input.erc721), whole), color: SUPPORT},
        {key: 'erc1155' as const, label: 'ERC1155 Transfers', count: input.erc1155, share: fmtPct(BigInt(input.erc1155), whole), color: WARN},
    ]
        .filter(item => item.count > 0)
        .sort((a, b) => b.count - a.count)

    return {total, items}
}
