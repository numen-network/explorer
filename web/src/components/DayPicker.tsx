'use client'

import {useState} from 'react'
import {Calendar as CalendarIcon} from 'lucide-react'
import {parseAsInteger, useQueryStates} from 'nuqs'
import {Button} from '@/components/ui/button'
import {Calendar} from '@/components/ui/calendar'
import {Popover, PopoverContent, PopoverTrigger} from '@/components/ui/popover'
import {dayFilter} from '@/lib/actionFilters'

const pad = (n: number) => String(n).padStart(2, '0')
const formatDay = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

// a day string is a wall date, utc parsing would shift it a day back in western zones
const parse = (s: string) => (s ? new Date(Number(s.slice(0, 4)), Number(s.slice(5, 7)) - 1, Number(s.slice(8, 10))) : undefined)

const URL_KEYS = {...dayFilter, page: parseAsInteger}

// single UTC day picker anchored to the newest indexed block's day, resets paging on change
export default function DayPicker({value, lastDay, ariaLabel = 'Select UTC day'}: {value: string; lastDay: string | null; ariaLabel?: string}) {
    const [open, setOpen] = useState(false)
    const [, setQuery] = useQueryStates(URL_KEYS, {shallow: false, history: 'push', scroll: false})

    if (lastDay == null) return null
    const today = parse(lastDay)!
    const selected = parse(value)

    const pick = (d: Date | undefined) => {
        if (!d) return
        setOpen(false)
        setQuery({day: formatDay(d), page: null})
    }

    return (
        <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger
                render={
                    <Button
                        variant="outline"
                        aria-label={ariaLabel}
                        className="h-8 justify-between gap-2 rounded-lg bg-card px-2.5 text-xs font-normal hover:bg-card hover:text-primary aria-expanded:bg-card aria-expanded:text-foreground"
                    />
                }
            >
                <span className="inline-flex items-center gap-1.5 font-mono tabular-nums">
                    <CalendarIcon className="size-3.5 text-muted-foreground" />
                    {value ? (
                        <>
                            <span>{value}</span>
                            <span className="text-[11px] font-sans text-dim">UTC</span>
                        </>
                    ) : (
                        <span className="font-sans text-muted-foreground">Select date</span>
                    )}
                </span>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-auto border p-0 leading-normal shadow-lg ring-0">
                <Calendar
                    mode="single"
                    selected={selected}
                    onSelect={pick}
                    captionLayout="dropdown"
                    defaultMonth={selected ?? today}
                    startMonth={new Date(today.getFullYear() - 10, 0)}
                    endMonth={today}
                    disabled={{after: today}}
                />
            </PopoverContent>
        </Popover>
    )
}
