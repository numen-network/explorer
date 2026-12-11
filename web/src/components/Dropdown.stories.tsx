import {useState, type ReactNode} from 'react'
import type {Meta, StoryObj} from '@storybook/nextjs-vite'
import {Coins, Shield} from 'lucide-react'
import {expect, screen, waitFor, within} from 'storybook/test'
import {expectFits} from '../../.storybook/fit'
import Dropdown, {type DropdownOption} from './Dropdown'

const meta = {title: 'Components/Dropdown'} satisfies Meta
export default meta
type Story = StoryObj<typeof meta>

function Demo<V extends string>({label = 'Pick', options, initial, fit}: {label?: string; options: DropdownOption<V>[]; initial: V; fit?: string[]}) {
    const [value, setValue] = useState(initial)
    return <Dropdown label={label} value={value} options={options} onChange={setValue} fit={fit} />
}

function Case({label, children}: {label: string; children: ReactNode}) {
    return (
        <div className="grid grid-cols-1 items-center gap-x-4 gap-y-1 py-2 sm:grid-cols-[160px_minmax(0,1fr)]" data-case={label}>
            <span className="text-xs text-muted-foreground">{label}</span>
            <div className="min-w-0">{children}</div>
        </div>
    )
}

const ACTIONS = [
    {value: 'all', label: 'All actions'},
    {value: 'vote', label: 'Vote'},
    {value: 'remove', label: 'Remove vote'},
    {value: 'delegate', label: 'Delegate'},
    {value: 'undelegate', label: 'Undelegate'},
]

const COUNTS = [
    {value: 'all', label: 'All', count: 152_131},
    {value: 'Balances', label: 'Balances', count: 599},
    {value: 'Identity', label: 'Identity', count: 0},
    {value: 'Timestamp', label: 'Timestamp', count: 137_749},
]

const TOKENS = [
    {value: 'native', label: 'NUMN'},
    {value: '0xa1795b3c6f74866c7def1df390f9e2e403dca2e9', label: 'WTMR', note: '0xa179…a2e9'},
    {value: '0xe3e3e3e3e3e3e3e3e3e3e3e3e3e3e3e3e3e3e3e3', label: 'LONGNAME', note: '0xe3e3…e3e3'},
]

const MIXED_ICONS: DropdownOption<string>[] = [
    {value: 'all', label: 'All tokens'},
    {value: 'numn', label: 'NUMN', icon: <Coins className="size-3.5 text-primary" />},
    {value: 'wtmr', label: 'WTMR', icon: <Shield className="size-3.5 text-good" />, note: '0xa179…a2e9'},
]

const LONG_LABEL: DropdownOption<string>[] = [
    {value: 'long', label: 'A very long governance track name', count: 152_131},
    {value: 'note', label: 'SUPERLONGSPAMTOKENSYMBOL', note: '0xa179…a2e9'},
]

// the open list spends the same room around its text as the trigger, and the
// trigger holds the widest row, counts and notes too, so the two match
async function listAsWide(trigger: HTMLElement, userEvent: {click: (el: Element) => Promise<void>; keyboard: (keys: string) => Promise<void>}) {
    const width = trigger.getBoundingClientRect().width
    await userEvent.click(trigger)
    const list = await screen.findByRole('listbox')
    await waitFor(() => expect(Math.abs(list.closest('[data-slot=select-content]')!.getBoundingClientRect().width - width)).toBeLessThan(1))
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull())
}

export const ClosedVariants: Story = {
    render: () => (
        <div className="divide-y">
            <Case label="plain & steady width">
                <Demo label="Plain" options={ACTIONS} initial="vote" />
            </Case>
            <Case label="with counts">
                <Demo label="With counts" options={COUNTS} initial="all" />
            </Case>
            <Case label="single option">
                <Demo label="Single option" options={[{value: '20', label: '20 / page'}]} initial="20" />
            </Case>
            <Case label="with notes">
                <Demo label="With notes" options={TOKENS} initial="0xa1795b3c6f74866c7def1df390f9e2e403dca2e9" />
            </Case>
            <Case label="mixed icons">
                <Demo label="Mixed icons" options={MIXED_ICONS} initial="all" />
            </Case>
            <Case label="shared fit width">
                <div className="flex flex-wrap gap-2">
                    <Demo label="Fit short" options={[{value: 'short', label: 'Short'}]} initial="short" fit={['Shared widest label']} />
                    <Demo label="Fit wide" options={[{value: 'wide', label: 'Shared widest label'}]} initial="wide" fit={['Short']} />
                </div>
            </Case>
            <Case label="narrow container">
                <div className="max-w-44" data-testid="narrow-dropdown">
                    <Demo label="Narrow" options={LONG_LABEL} initial="long" />
                </div>
            </Case>
        </div>
    ),
    play: async ({canvas, userEvent}) => {
        await document.fonts.ready
        // plain trigger stays the same width after switching from short to longer option and matches listbox width
        const plain = canvas.getByRole('combobox', {name: 'Plain'})
        const plainWidth = plain.getBoundingClientRect().width
        await userEvent.click(plain)
        await userEvent.click(await screen.findByRole('option', {name: 'Remove vote'}))
        await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull())
        expect(plain.getBoundingClientRect().width).toBe(plainWidth)
        await listAsWide(plain, userEvent)

        // counts appear formatted in the open listbox (including 0) and stay hidden from the closed trigger
        const counts = canvas.getByRole('combobox', {name: 'With counts'})
        expect(counts.textContent).toBe('All')
        await userEvent.click(counts)
        const countList = await screen.findByRole('listbox')
        expect(within(countList).getAllByRole('option').map(o => o.textContent)).toEqual(['All152,131', 'Balances599', 'Identity0', 'Timestamp137,749'])
        await userEvent.keyboard('{Escape}')
        await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull())
        await listAsWide(counts, userEvent)

        // single option opens with one selected entry matching trigger width
        const single = canvas.getByRole('combobox', {name: 'Single option'})
        expect(single.textContent).toBe('20 / page')
        await userEvent.click(single)
        const singleList = await screen.findByRole('listbox')
        const singleOpts = within(singleList).getAllByRole('option')
        expect(singleOpts).toHaveLength(1)
        expect(singleOpts[0]).toHaveAttribute('aria-selected', 'true')
        await userEvent.keyboard('{Escape}')
        await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull())
        await listAsWide(single, userEvent)

        // notes appear beside the picked label while holding the widest trigger width
        const notes = canvas.getByRole('combobox', {name: 'With notes'})
        expect(notes).toHaveTextContent(/^WTMR0xa179…a2e9$/)
        const notesWidth = notes.getBoundingClientRect().width
        await userEvent.click(notes)
        await userEvent.click(await screen.findByRole('option', {name: /^NUMN/}))
        await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull())
        expect(notes).toHaveTextContent(/^NUMN$/)
        expect(notes.getBoundingClientRect().width).toBe(notesWidth)
        await userEvent.click(notes)
        await userEvent.click(await screen.findByRole('option', {name: /^LONGNAME/}))
        await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull())
        expect(notes).toHaveTextContent(/^LONGNAME0xe3e3…e3e3$/)
        expect(notes.getBoundingClientRect().width).toBe(notesWidth)
        await listAsWide(notes, userEvent)

        // mixed icons reserve a 16px IconSlot on every row so labels align whether an option carries an icon or not
        const icons = canvas.getByRole('combobox', {name: 'Mixed icons'})
        const iconsWidth = icons.getBoundingClientRect().width
        expect(icons.querySelector('[data-slot=select-value] svg')).toBeNull()
        await userEvent.click(icons)
        const iconList = await screen.findByRole('listbox')
        const labelLefts = within(iconList)
            .getAllByRole('option')
            .map(o => Math.round(o.querySelector('span.grow')!.getBoundingClientRect().left))
        expect(new Set(labelLefts).size).toBe(1)
        await userEvent.click(within(iconList).getByRole('option', {name: /^NUMN/}))
        await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull())
        expect(icons.querySelector('[data-slot=select-value] svg')).not.toBeNull()
        expect(icons.getBoundingClientRect().width).toBe(iconsWidth)
        await listAsWide(icons, userEvent)

        // fit matches trigger width across disjoint option sets
        const fitShort = canvas.getByRole('combobox', {name: 'Fit short'})
        const fitWide = canvas.getByRole('combobox', {name: 'Fit wide'})
        expect(Math.abs(fitShort.getBoundingClientRect().width - fitWide.getBoundingClientRect().width)).toBeLessThan(1)

        // narrow container clamps trigger width, truncates long labels, and keeps open-listbox tails inside the popup
        const narrowBox = canvas.getByTestId('narrow-dropdown')
        const narrowTrigger = within(narrowBox).getByRole('combobox', {name: 'Narrow'})
        const visibleLabel = narrowTrigger.querySelector<HTMLElement>('span.truncate:not([aria-hidden])')!
        expectFits(narrowBox)
        expect(visibleLabel.scrollWidth).toBeGreaterThan(visibleLabel.clientWidth)

        await userEvent.click(narrowTrigger)
        const narrowList = await screen.findByRole('listbox')
        const narrowPopup = narrowList.closest<HTMLElement>('[data-slot=select-content]')!
        await waitFor(() => expect(Math.abs(narrowPopup.getBoundingClientRect().width - narrowTrigger.getBoundingClientRect().width)).toBeLessThan(1))
        const narrowPopupRect = narrowPopup.getBoundingClientRect()
        expectFits(narrowPopup, narrowList)
        for (const option of within(narrowList).getAllByRole('option')) {
            const labelEl = option.querySelector<HTMLElement>('span.truncate')!
            const tailEl = labelEl.nextElementSibling as HTMLElement
            expect(labelEl.scrollWidth).toBeGreaterThan(labelEl.clientWidth)
            const tailRect = tailEl.getBoundingClientRect()
            expect(tailRect.left).toBeGreaterThanOrEqual(narrowPopupRect.left)
            expect(tailRect.right).toBeLessThanOrEqual(narrowPopupRect.right - 24)
        }
        await userEvent.keyboard('{Escape}')
        await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull())
    },
}

// the open list sits over the trigger with the picked option on top of it,
// given room above for the options before it
export const Open: Story = {
    render: () => (
        <div className="pt-40">
            <Demo options={ACTIONS} initial="delegate" />
        </div>
    ),
    play: async ({canvas, userEvent}) => {
        const trigger = canvas.getByRole('combobox', {name: 'Pick'})
        const top = trigger.getBoundingClientRect().top
        await userEvent.click(trigger)
        const picked = await screen.findByRole('option', {name: 'Delegate', selected: true})
        await waitFor(() => expect(Math.abs(picked.getBoundingClientRect().top - top)).toBeLessThan(8))
    },
}
