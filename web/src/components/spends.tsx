import {Tip} from '@/components/Tip'
import {Badge} from '@/components/ui/badge'
import {SPEND_STATE_TIP, SPEND_STATE_TONE, type SpendState} from '@/lib/spends'

export function SpendTag({state}: {state: SpendState}) {
    return (
        <Tip text={SPEND_STATE_TIP[state]}>
            <span>
                <Badge variant={SPEND_STATE_TONE[state]}>{state}</Badge>
            </span>
        </Tip>
    )
}
