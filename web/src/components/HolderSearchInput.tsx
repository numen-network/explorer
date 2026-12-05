'use client'

import {CornerDownLeft, Search, X} from 'lucide-react'
import {parseAsInteger, useQueryStates} from 'nuqs'
import {useEffect, useState} from 'react'
import {cn} from 'cn'
import {InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput} from '@/components/ui/input-group'
import {searchFilter} from '@/lib/actionFilters'
import {isH160} from '@/lib/evm'

const URL_KEYS = {...searchFilter, page: parseAsInteger, size: parseAsInteger}
const INVALID_ADDRESS = 'Please enter a valid address.'

export default function HolderSearchInput({placeholder = 'Search Address', className}: {placeholder?: string; className?: string}) {
    const [{q}, setFilters] = useQueryStates(URL_KEYS, {shallow: false, history: 'push', scroll: false})
    const [text, setText] = useState(q)
    const [invalid, setInvalid] = useState(() => q.trim() !== '' && !isH160(q.trim()))

    useEffect(() => {
        setText(q)
        setInvalid(q.trim() !== '' && !isH160(q.trim()))
    }, [q])

    const clear = () => {
        setText('')
        setInvalid(false)
        if (q) void setFilters({q: null, page: null, size: null})
    }

    const submit = () => {
        const trimmed = text.trim()
        if (!trimmed) {
            clear()
            return
        }
        if (!isH160(trimmed)) {
            setInvalid(true)
            return
        }
        const normalized = trimmed.toLowerCase()
        setText(normalized)
        setInvalid(false)
        void setFilters({q: normalized, page: null, size: null})
    }

    const onChange = (value: string) => {
        setText(value)
        setInvalid(false)
        if (!value.trim() && q) void setFilters({q: null, page: null, size: null})
    }

    const onBlur = () => {
        const trimmed = text.trim()
        setInvalid(trimmed !== '' && !isH160(trimmed))
    }

    return (
        <div className={cn('flex w-full flex-col gap-1 sm:w-96 md:w-[29.5rem]', className)}>
            <InputGroup className="bg-card">
                <InputGroupAddon className="pr-[3px] pl-3">
                    <Search className="size-[15px] text-dim" />
                </InputGroupAddon>
                <InputGroupInput
                    value={text}
                    onChange={e => onChange(e.target.value)}
                    onKeyDown={e => {
                        if (e.key === 'Enter') {
                            e.preventDefault()
                            submit()
                        }
                    }}
                    onBlur={onBlur}
                    placeholder={placeholder}
                    aria-label={placeholder}
                    aria-invalid={invalid || undefined}
                    spellCheck={false}
                    className="pr-1 text-sm placeholder:text-dim"
                />
                <InputGroupAddon align="inline-end" className="gap-0.5 pr-1.5">
                    {text && (
                        <InputGroupButton
                            size="icon-xs"
                            aria-label="Clear address"
                            onMouseDown={e => e.preventDefault()}
                            onClick={clear}
                            className="text-muted-foreground hover:text-foreground"
                        >
                            <X className="size-3.5" />
                        </InputGroupButton>
                    )}
                    <InputGroupButton
                        size="icon-xs"
                        aria-label="Submit address"
                        onMouseDown={e => e.preventDefault()}
                        onClick={submit}
                        className="text-muted-foreground hover:text-foreground"
                    >
                        <CornerDownLeft className="size-3.5" />
                    </InputGroupButton>
                </InputGroupAddon>
            </InputGroup>
            {invalid && (
                <span role="alert" className="text-xs text-destructive">
                    {INVALID_ADDRESS}
                </span>
            )}
        </div>
    )
}
