import Approx from '@/components/Approx'
import {NONE} from '@/components/Detail'
import type {KpiValue} from '@/lib/charts'

export default function KpiValueView({value, decimals, symbol}: {value: KpiValue; decimals: number; symbol: string}) {
    switch (value.kind) {
        case 'none':
            return NONE
        case 'text':
            return value.text
        case 'amount':
            return <Approx planck={value.planck} decimals={decimals} symbol={symbol} move={value.move} breakable />
    }
}
