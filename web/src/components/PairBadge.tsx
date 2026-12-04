import {cn} from 'cn'
import {Tip} from '@/components/Tip'
import {Badge} from '@/components/ui/badge'
import {pairLabel, RECEIPT_TOKEN_TIP} from '@/lib/evmLabels'
import type {TokenPair} from '@/lib/gql'

// a pair's share token names the two tokens it pools, any other token shows nothing
export default function PairBadge({token, className}: {token: TokenPair; className?: string}) {
    const label = pairLabel(token)
    if (!label) return null
    return (
        <Tip text={RECEIPT_TOKEN_TIP}>
            <Badge variant="idle" className={cn('font-normal', className)}>
                {label}
            </Badge>
        </Tip>
    )
}
