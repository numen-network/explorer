'use client'

import {useState, type ReactNode} from 'react'
import {Button} from '@/components/ui/button'
import {Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle} from '@/components/ui/dialog'
import {Input} from '@/components/ui/input'
import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from '@/components/ui/select'

type Choice = '18' | '6' | '8' | 'custom'

const MAX_ZEROES = 77

const PRESETS: Record<Exclude<Choice, 'custom'>, {zeroes: number; label: ReactNode; helper: string}> = {
    '18': {zeroes: 18, label: <>10<sup className="text-[10px]">18</sup></>, helper: 'Add eighteen zeroes'},
    '6': {zeroes: 6, label: <>10<sup className="text-[10px]">6</sup></>, helper: 'Add six zeroes'},
    '8': {zeroes: 8, label: <>10<sup className="text-[10px]">8</sup></>, helper: 'Add eight zeroes'},
}

export default function AddZeroesDialog({
    open,
    onOpenChange,
    onAdd,
}: {
    open: boolean
    onOpenChange: (open: boolean) => void
    onAdd: (zeroes: number) => void
}) {
    const [choice, setChoice] = useState<Choice>('18')
    const [custom, setCustom] = useState('')

    const close = () => {
        setChoice('18')
        setCustom('')
        onOpenChange(false)
    }

    const zeroes = choice === 'custom' ? Number(custom) : PRESETS[choice].zeroes
    const valid = Number.isInteger(zeroes) && zeroes >= 1 && zeroes <= MAX_ZEROES

    const submit = () => {
        if (!valid) return
        onAdd(zeroes)
        close()
    }

    return (
        <Dialog open={open} onOpenChange={next => (next ? onOpenChange(true) : close())}>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>Add Zeroes</DialogTitle>
                </DialogHeader>
                <div className="space-y-2.5">
                    <Select value={choice} onValueChange={v => setChoice((v ?? '18') as Choice)}>
                        <SelectTrigger aria-label="Power of ten" className="h-9 w-full border-foreground/15 bg-background px-3">
                            <SelectValue>{choice === 'custom' ? 'Custom' : PRESETS[choice].label}</SelectValue>
                        </SelectTrigger>
                        <SelectContent align="start" alignItemWithTrigger={false} className="border shadow-lg ring-0">
                            <SelectItem value="18" label="10^18">
                                {PRESETS['18'].label}
                            </SelectItem>
                            <SelectItem value="6" label="10^6">
                                {PRESETS['6'].label}
                            </SelectItem>
                            <SelectItem value="8" label="10^8">
                                {PRESETS['8'].label}
                            </SelectItem>
                            <SelectItem value="custom" label="Custom">
                                Custom
                            </SelectItem>
                        </SelectContent>
                    </Select>

                    {choice === 'custom' ? (
                        <div className="space-y-1.5 pt-1">
                            <Input
                                type="text"
                                inputMode="numeric"
                                value={custom}
                                onChange={e => {
                                    const digits = e.target.value.replace(/[^0-9]/g, '')
                                    if (!digits) {
                                        setCustom('')
                                        return
                                    }
                                    setCustom(String(Math.min(Number(digits), MAX_ZEROES)))
                                }}
                                onKeyDown={e => {
                                    if (e.key === 'Enter') {
                                        e.preventDefault()
                                        submit()
                                    }
                                }}
                                placeholder="Enter the number of zeroes to add"
                                className="h-9 border-foreground/15 bg-background px-3 text-sm"
                            />
                            <p className="text-xs text-muted-foreground">Example: 3 to add three (000) zeroes.</p>
                        </div>
                    ) : (
                        <p className="text-xs text-muted-foreground">{PRESETS[choice].helper}</p>
                    )}
                </div>
                <DialogFooter>
                    <Button type="button" variant="outline" onClick={close}>
                        Cancel
                    </Button>
                    <Button type="button" disabled={!valid} onClick={submit}>
                        Add
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}
