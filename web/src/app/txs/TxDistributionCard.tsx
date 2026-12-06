'use client'

import DistributionCard from '@/components/DistributionCard'
import type {TxDistribution} from '@/lib/txDistribution'

export default function TxDistributionCard({distribution}: {distribution: TxDistribution}) {
    return (
        <DistributionCard
            title="Transaction Distribution (Yesterday)"
            typeLabel="Transaction Type"
            countLabel="Txns"
            unit="Txns"
            total={distribution.total}
            items={distribution.items}
            moreHref="/charts/evm-transactions"
            slot="tx-distribution"
        />
    )
}
