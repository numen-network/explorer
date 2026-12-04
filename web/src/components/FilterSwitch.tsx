'use client'

import {useId} from 'react'
import {useRouter} from 'next/navigation'
import {cn} from 'cn'
import HelpTip from '@/components/HelpTip'
import {Label} from '@/components/ui/label'
import {Switch} from '@/components/ui/switch'

interface Props {
    label: string
    checked: boolean
    href: string
    tip?: string
    className?: string
}

export function FilterSwitch({label, checked, href, tip, className}: Props) {
    const id = useId()
    const labelId = `${id}-label`
    const router = useRouter()
    return (
        <div className={cn('flex items-center gap-2', className)}>
            <span className="inline-flex items-center text-xs text-muted-foreground">
                <Label id={labelId} htmlFor={id} className="cursor-pointer text-xs font-normal text-muted-foreground">
                    {label}
                </Label>
                {tip && <HelpTip text={tip} />}
            </span>
            <Switch
                id={id}
                aria-labelledby={labelId}
                checked={checked}
                onCheckedChange={() => router.push(href, {scroll: false})}
                className="cursor-pointer after:-inset-x-1.5 data-unchecked:bg-dim"
            />
        </div>
    )
}
