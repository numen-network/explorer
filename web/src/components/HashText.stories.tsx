import type {Meta, StoryObj} from '@storybook/nextjs-vite'
import type {ReactNode} from 'react'
import {expect, within} from 'storybook/test'
import {shortHash} from '@/lib/format'
import {SUBJECT_EVM} from '../../../mock/fixtures/accounts.js'
import {hashOf} from '../../../mock/fixtures.js'
import {expectFits, expectHalves} from '../../.storybook/fit'
import HashText from './HashText'
import {Table, TableBody, TableCell, TableRow} from './ui/table'

const meta = {title: 'Components/HashText'} satisfies Meta
export default meta
type Story = StoryObj<typeof meta>

const HASH = hashOf('block', 1)
const SELECTOR_10 = '0xa9059cbb'
const BOUNDARY_11 = '0x123456789'
const BOUNDARY_12 = '0x123456789a'

const CASES: [label: string, hash: string, expectedShort: string][] = [
    ['H256', HASH, shortHash(HASH)],
    ['H160', SUBJECT_EVM, shortHash(SUBJECT_EVM)],
    ['10 chars (selector)', SELECTOR_10, SELECTOR_10],
    ['11 chars (at limit)', BOUNDARY_11, BOUNDARY_11],
    ['12 chars (truncated)', BOUNDARY_12, '0x1234…789a'],
]

function Case({label, children}: {label: string; children: ReactNode}) {
    return (
        <div className="grid grid-cols-1 items-center gap-x-4 gap-y-1 py-2 font-mono text-sm sm:grid-cols-[180px_minmax(0,1fr)]">
            <span className="font-sans text-xs text-muted-foreground">{label}</span>
            <div className="min-w-0 break-all">{children}</div>
        </div>
    )
}

export const ShortAndFull: Story = {
    render: () => (
        <div className="divide-y">
            {CASES.map(([label, hash]) => (
                <Case key={label} label={label}>
                    <div className="space-y-1">
                        <div>
                            <span className="mr-2 font-sans text-xs text-muted-foreground">short</span>
                            <span data-testid={`short-${label}`}>
                                <HashText hash={hash} />
                            </span>
                        </div>
                        <div>
                            <span className="mr-2 font-sans text-xs text-muted-foreground">full</span>
                            <span data-testid={`full-${label}`}>
                                <HashText full hash={hash} />
                            </span>
                        </div>
                    </div>
                </Case>
            ))}
        </div>
    ),
    play: async ({canvas, canvasElement}) => {
        for (const [label, hash, expectedShort] of CASES) {
            const shortEl = canvas.getByTestId(`short-${label}`)
            const fullEl = canvas.getByTestId(`full-${label}`)
            expect(shortEl.textContent).toBe(expectedShort)
            expect(fullEl.innerText).toBe(hash)
            await expect(fullEl.firstElementChild).toBeVisible()
        }
        expectFits(canvasElement.firstElementChild!, canvasElement.firstElementChild!.firstElementChild!)
    },
}

// a line wraps a full hash to fit. a table cell narrower than sm keeps 0x4…4
// so the other columns stay in view, a wider column too narrow for the full
// hash splits it at the middle
export const FullInLineAndCell: Story = {
    render: () => (
        <div className="max-w-72 space-y-3 font-mono text-sm">
            {[HASH, SUBJECT_EVM].map(hash => (
                <div key={hash}>
                    <HashText full hash={hash} />
                </div>
            ))}
            <Table>
                <TableBody>
                    {[HASH, SUBJECT_EVM].map(hash => (
                        <TableRow key={hash}>
                            <TableCell>
                                <HashText full hash={hash} />
                            </TableCell>
                        </TableRow>
                    ))}
                </TableBody>
            </Table>
        </div>
    ),
    play: async ({canvas}) => {
        const narrow = matchMedia('(width < 40rem)').matches
        for (const hash of [HASH, SUBJECT_EVM]) {
            const [line, cell] = canvas.getAllByText(hash)
            await expect(line).toBeVisible()
            expectFits(line.parentElement!)
            if (!narrow) {
                expectHalves(cell)
                continue
            }
            await expect(cell).not.toBeVisible()
            await expect(within(cell.closest('td')!).getByText(shortHash(hash))).toBeVisible()
        }
    },
}
