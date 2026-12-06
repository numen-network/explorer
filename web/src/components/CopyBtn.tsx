'use client'
import {useEffect, useRef, useState} from 'react'
import {Check, Copy} from 'lucide-react'
import {cn} from 'cn'
import {Tip} from '@/components/Tip'
import {Button} from '@/components/ui/button'
import {INLINE_ICON_BUTTON} from './inlineIconButton'

function useCopy(text: string) {
    const [ok, setOk] = useState(false)
    const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
    useEffect(() => () => clearTimeout(timer.current), [])
    const copy = () => {
        navigator.clipboard
            ?.writeText(text)
            .then(() => {
                clearTimeout(timer.current)
                setOk(true)
                timer.current = setTimeout(() => setOk(false), 1200)
            })
            .catch(() => {})
    }
    return {ok, copy}
}

export default function CopyBtn({text}: {text: string}) {
    const {ok, copy} = useCopy(text)
    return (
        <Button variant="outline" size="icon-xs" aria-label="copy" onClick={copy} className={cn(INLINE_ICON_BUTTON, 'ml-1.5')}>
            {ok ? <Check className="size-2.5 text-good" /> : <Copy className="size-2.5" />}
        </Button>
    )
}

export function InlineCopy({text, inline = false, className}: {text: string; inline?: boolean; className?: string}) {
    const {ok, copy} = useCopy(text)
    return (
        <Tip text={ok ? 'Copied' : 'Copy to clipboard'} closeOnClick={false} sideOffset={6}>
            <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                aria-label="Copy to clipboard"
                onClick={e => {
                    e.preventDefault()
                    e.stopPropagation()
                    copy()
                }}
                className={cn(
                    "relative size-4 shrink-0 rounded text-muted-foreground transition-opacity before:absolute before:-inset-y-1.5 before:-right-1.5 before:-left-0.5 before:content-[''] hover:bg-primary-soft hover:text-primary focus-visible:opacity-100 group-hover/addr:opacity-100 group-focus-within/addr:opacity-100 [@media(hover:none)]:opacity-100",
                    ok ? 'text-good opacity-100 hover:text-good' : 'opacity-0',
                    inline && 'top-[calc(0.5ex-0.5cap)] ml-1.5 align-middle',
                    className
                )}
            >
                {ok ? <Check className="size-3" /> : <Copy className="size-3" />}
            </Button>
        </Tip>
    )
}
