import type {Meta, StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {CHARTS, GROUPS} from '@/lib/charts'
import {expectFits} from '../../.storybook/fit'
import ChartList from './ChartList'

const meta = {
    title: 'Pages/Charts/Chart list',
    component: ChartList,
} satisfies Meta<typeof ChartList>
export default meta
type Story = StoryObj<typeof meta>

const groupHeaders = (nav: HTMLElement) => [...nav.querySelectorAll(':scope > div > div > div:first-child')].map(el => el.textContent)

const ACTIVE_CASES: {label: string; active?: string; current: string[]}[] = [
    {label: 'no active', current: []},
    {label: 'first active', active: 'blocks', current: ['/charts/blocks']},
    {label: 'last active', active: 'treasury', current: ['/charts/treasury']},
]

export const ActiveSelection: Story = {
    render: () => (
        <div className="flex flex-wrap items-start gap-6">
            {ACTIVE_CASES.map(({label, active}) => (
                <div key={label} data-case={label} className="w-full max-w-[220px] space-y-2">
                    <div className="text-xs font-medium text-muted-foreground">{label}</div>
                    <ChartList active={active} />
                </div>
            ))}
        </div>
    ),
    play: async ({canvasElement}) => {
        for (const {label, current} of ACTIVE_CASES) {
            const box = canvasElement.querySelector<HTMLElement>(`[data-case="${label}"]`)!
            const nav = within(box).getByRole('navigation', {name: 'Charts'})
            expect(within(nav).getAllByRole('link')).toHaveLength(CHARTS.length)
            expect(groupHeaders(nav)).toEqual(GROUPS)
            expect(within(nav).queryAllByRole('link', {current: 'page'}).map(link => link.getAttribute('href'))).toEqual(current)
            expectFits(box)
        }
    },
}

const SEARCH_CASES = ['title match', 'active match', 'group match', 'no match'] as const

export const SearchFilter: Story = {
    render: () => (
        <div className="flex flex-wrap items-start gap-6">
            {SEARCH_CASES.map(label => (
                <div key={label} data-case={label} className="w-full max-w-[220px] space-y-2">
                    <div className="text-xs font-medium text-muted-foreground">{label}</div>
                    <ChartList active="blocks" />
                </div>
            ))}
        </div>
    ),
    play: async ({canvasElement, userEvent}) => {
        const boxOf = (label: string) => canvasElement.querySelector<HTMLElement>(`[data-case="${label}"]`)!

        const titleBox = boxOf('title match')
        const titleNav = within(titleBox).getByRole('navigation', {name: 'Charts'})
        const titleInput = within(titleBox).getByPlaceholderText('Search by chart name')
        await userEvent.type(titleInput, '   ')
        expect(within(titleNav).getAllByRole('link')).toHaveLength(CHARTS.length)
        expect(groupHeaders(titleNav)).toEqual(GROUPS)
        expect(within(titleNav).getAllByRole('link', {current: 'page'}).map(l => l.getAttribute('href'))).toEqual(['/charts/blocks'])
        await userEvent.clear(titleInput)
        await userEvent.type(titleInput, '  ISSU  ')
        expect(within(titleNav).getAllByRole('link')).toHaveLength(4)
        expect(groupHeaders(titleNav)).toEqual(['Supply'])
        expect(within(titleNav).queryByRole('link', {current: 'page'})).toBeNull()

        const activeBox = boxOf('active match')
        const activeNav = within(activeBox).getByRole('navigation', {name: 'Charts'})
        const activeInput = within(activeBox).getByPlaceholderText('Search by chart name')
        await userEvent.type(activeInput, 'BLOCKS')
        expect(within(activeNav).getAllByRole('link').map(l => l.getAttribute('href'))).toEqual(['/charts/blocks'])
        expect(groupHeaders(activeNav)).toEqual(['Network'])
        expect(within(activeNav).getAllByRole('link', {current: 'page'}).map(l => l.getAttribute('href'))).toEqual(['/charts/blocks'])
        await userEvent.clear(activeInput)
        expect(within(activeNav).getAllByRole('link')).toHaveLength(CHARTS.length)
        expect(groupHeaders(activeNav)).toEqual(GROUPS)
        expect(within(activeNav).getAllByRole('link', {current: 'page'}).map(l => l.getAttribute('href'))).toEqual(['/charts/blocks'])
        await userEvent.type(activeInput, 'blocks')
        expect(within(activeNav).getAllByRole('link', {current: 'page'}).map(l => l.getAttribute('href'))).toEqual(['/charts/blocks'])

        const groupBox = boxOf('group match')
        const groupNav = within(groupBox).getByRole('navigation', {name: 'Charts'})
        await userEvent.type(within(groupBox).getByPlaceholderText('Search by chart name'), 'governance')
        expect(within(groupNav).getAllByRole('link').map(l => l.getAttribute('href'))).toEqual(['/charts/referenda'])
        expect(groupHeaders(groupNav)).toEqual(['Governance'])
        expect(within(groupNav).queryByRole('link', {current: 'page'})).toBeNull()

        const emptyBox = boxOf('no match')
        const emptyNav = within(emptyBox).getByRole('navigation', {name: 'Charts'})
        await userEvent.type(within(emptyBox).getByPlaceholderText('Search by chart name'), 'hashrate')
        expect(within(emptyNav).queryAllByRole('link')).toEqual([])
        expect(groupHeaders(emptyNav)).toEqual([])
        expect(within(emptyNav).getByText('No chart by that name.')).toBeVisible()

        for (const label of SEARCH_CASES) expectFits(boxOf(label))
    },
}
