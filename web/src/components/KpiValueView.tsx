import {Fragment} from 'react'
import Approx from '@/components/Approx'
import {NONE} from '@/components/Detail'
import type {KpiValue} from '@/lib/charts'

export default function KpiValueView({value, decimals, symbol}: {value: KpiValue; decimals: number; symbol: string}) {
    switch (value.kind) {
        case 'none':
            return NONE
        case 'text':
            return value.text.split(',').map((part, i) => (i ? <Fragment key={i}>,<wbr />{part}</Fragment> : part))
        case 'amount':
            return <Approx planck={value.planck} decimals={decimals} symbol={symbol} move={value.move} breakable />
    }
}
