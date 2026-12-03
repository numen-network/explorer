import HelpTip from '@/components/HelpTip'
import {Tip} from '@/components/Tip'
import {Badge} from '@/components/ui/badge'

export const NUMEN_ONLY_TIP = 'Derived from a native Numen account. Valid on Numen only. Funds sent on Ethereum, Base, or from exchanges are lost.'

export default function NumenOnlyBadge() {
    return (
        <span className="inline-flex items-center font-sans text-muted-foreground">
            <Tip text={NUMEN_ONLY_TIP}>
                <Badge variant="neg">Numen only</Badge>
            </Tip>
            <HelpTip text={NUMEN_ONLY_TIP} />
        </span>
    )
}
