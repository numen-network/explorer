import type {Meta, StoryObj} from '@storybook/nextjs-vite'
import {expect, screen, userEvent, waitFor, within} from 'storybook/test'
import {shortAddr} from '@/components/AddressText'
import {shortHash} from '@/lib/format'
import {ss58Encode} from '@/lib/ss58'
import {CHAIN, FULL_FIELDS, subject, subUnder} from '../../../../mock/fixtures/accounts.js'
import {hashOf, identity, PEOPLE} from '../../../../mock/fixtures.js'
import {all, cardsFit} from '../../../.storybook/fit'
import Identity from './Identity'

const meta = {title: 'Pages/Account/Identity | Direct'} satisfies Meta
export default meta
type Story = StoryObj<typeof meta>

const card = (traits: object) => (
    <div className="max-w-2xl">
        <Identity a={subject(traits)} chain={CHAIN} />
    </div>
)

const polarisSub = subUnder(PEOPLE[0], 'payouts')

const withBio = (bio: string) => card(identity('Aurora Labs', {...FULL_FIELDS, bio}))

const rowValue = (root: HTMLElement, label: string) => within(root).getByText(label, {selector: 'div'}).nextElementSibling!.textContent

const sectionOf = (root: HTMLElement, key: string) => root.querySelector<HTMLElement>(`[data-case="${key}"]`)!

export const Full: Story = {
    render: () => card(identity('Aurora Labs', FULL_FIELDS)),
    play: all(cardsFit, async ({canvasElement}) => {
        expect(canvasElement.querySelectorAll('[data-slot=card]')).toHaveLength(1)
        expect(rowValue(canvasElement, 'Display')).toBe('Aurora Labs')
        expect(rowValue(canvasElement, 'Web')).toBe(FULL_FIELDS.web)
        expect(rowValue(canvasElement, 'Email')).toBe(FULL_FIELDS.email)
        expect(rowValue(canvasElement, 'GitHub')).toBe(FULL_FIELDS.github)
        expect(rowValue(canvasElement, 'Matrix')).toBe(FULL_FIELDS.matrix)
        expect(rowValue(canvasElement, 'X')).toBe(FULL_FIELDS.x)
        expect(rowValue(canvasElement, 'Telegram')).toBe(FULL_FIELDS.telegram)
        expect(rowValue(canvasElement, 'Discord')).toBe(FULL_FIELDS.discord)
        expect(rowValue(canvasElement, 'Bio')).toBe(FULL_FIELDS.bio)
    }),
}

export const BioVariants: Story = {
    render: () => (
        <div className="space-y-6">
            <section data-case="one-line" className="space-y-2">
                <div className="text-xs font-medium text-muted-foreground">Single line (no dialog)</div>
                {withBio('Validator operator since genesis.')}
            </section>
            <section data-case="trailing-whitespace" className="space-y-2">
                <div className="text-xs font-medium text-muted-foreground">Trailing blank lines (no dialog)</div>
                {withBio('Validator operator.\n   \n')}
            </section>
            <section data-case="short-and-full" className="space-y-2">
                <div className="text-xs font-medium text-muted-foreground">Short line and full markdown bio</div>
                {withBio('Treasury-minded validator\n## Votes\n- **Root** and Treasurer tracks')}
            </section>
            <section data-case="full-only" className="space-y-2">
                <div className="text-xs font-medium text-muted-foreground">Full bio with empty first line</div>
                {withBio('\nVotes within a day')}
            </section>
        </div>
    ),
    play: all(cardsFit, async ({canvasElement}) => {
        const oneLine = sectionOf(canvasElement, 'one-line')
        expect(rowValue(oneLine, 'Bio')).toBe('Validator operator since genesis.')
        expect(within(oneLine).queryByRole('button', {name: 'Bio'})).toBeNull()

        const trailing = sectionOf(canvasElement, 'trailing-whitespace')
        expect(rowValue(trailing, 'Bio')).toBe('Validator operator.')
        expect(within(trailing).queryByRole('button', {name: 'Bio'})).toBeNull()

        const shortAndFull = sectionOf(canvasElement, 'short-and-full')
        expect(rowValue(shortAndFull, 'Bio')).toBe('Treasury-minded validator')
        await userEvent.click(within(shortAndFull).getByRole('button', {name: 'Bio'}))
        const firstDialog = await screen.findByRole('dialog')
        expect(firstDialog.querySelector('p[dir=auto]')!.textContent).toBe('Treasury-minded validator')
        expect(within(firstDialog).getByRole('heading', {level: 2, name: 'Votes'})).toBeInTheDocument()
        expect(within(firstDialog).getByText('Root').tagName).toBe('STRONG')
        await userEvent.click(within(firstDialog).getByRole('button', {name: 'Close'}))
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

        const fullOnly = sectionOf(canvasElement, 'full-only')
        expect(rowValue(fullOnly, 'Bio')).toBe('—')
        await userEvent.click(within(fullOnly).getByRole('button', {name: 'Bio'}))
        const secondDialog = await screen.findByRole('dialog')
        expect(secondDialog.querySelector('p[dir=auto]')).toBeNull()
        expect(secondDialog.querySelector<HTMLElement>('.prose')!.innerText).toBe('Votes within a day')
        await userEvent.click(within(secondDialog).getByRole('button', {name: 'Close'}))
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    }),
}

export const DisplayOnly: Story = {
    render: () => card(identity('Aurora Labs')),
    play: all(cardsFit, async ({canvasElement}) => {
        expect(canvasElement.querySelectorAll('[data-slot=card]')).toHaveLength(1)
        expect(rowValue(canvasElement, 'Display')).toBe('Aurora Labs')
        for (const label of ['Web', 'Email', 'GitHub', 'Matrix', 'X', 'Telegram', 'Discord', 'Bio']) {
            expect(rowValue(canvasElement, label)).toBe('—')
        }
    }),
}

export const DirectAndSub: Story = {
    render: () => card({...identity('Aurora Labs', FULL_FIELDS), ...polarisSub}),
    play: all(cardsFit, async ({canvasElement}) => {
        const cards = [...canvasElement.querySelectorAll<HTMLElement>('[data-slot=card]')]
        expect(cards).toHaveLength(2)
        expect(rowValue(cards[0], 'Display')).toBe('Aurora Labs')
        expect(rowValue(cards[0], 'Email')).toBe(FULL_FIELDS.email)
        expect(rowValue(cards[1], 'Display')).toBe('Polaris Guild/payouts')
        expect(within(cards[1]).getByRole('link', {name: /Polaris Guild/})).toHaveAttribute('href', `/account/${ss58Encode(PEOPLE[0].id, CHAIN.ss58)}`)
    }),
}

export const SubDisplayVariants: Story = {
    render: () => (
        <div className="space-y-6">
            <section data-case="named" className="space-y-2">
                <div className="text-xs font-medium text-muted-foreground">Named sub under named super</div>
                {card(polarisSub)}
            </section>
            <section data-case="hashed" className="space-y-2">
                <div className="text-xs font-medium text-muted-foreground">BlakeTwo256 hashed sub</div>
                {card({...polarisSub, identitySubName: null, identitySubData: {__kind: 'BlakeTwo256', value: hashOf('sub', 1)}})}
            </section>
            <section data-case="nameless-sub" className="space-y-2">
                <div className="text-xs font-medium text-muted-foreground">Sub with Data None</div>
                {card({...polarisSub, identitySubName: null, identitySubData: {__kind: 'None'}})}
            </section>
            <section data-case="nameless-super" className="space-y-2">
                <div className="text-xs font-medium text-muted-foreground">Named sub under nameless super</div>
                {card(subUnder({...PEOPLE[0], identityDisplay: null, identityJson: null}, 'payouts'))}
            </section>
        </div>
    ),
    play: all(cardsFit, async ({canvasElement}) => {
        const named = sectionOf(canvasElement, 'named')
        expect(within(named).getByText('No direct identity')).toBeVisible()
        expect(rowValue(named, 'Display')).toBe('Polaris Guild/payouts')
        expect(rowValue(named, 'Sub of')).toBe('Polaris Guild')

        const hashed = sectionOf(canvasElement, 'hashed')
        expect(within(hashed).getByText('No direct identity')).toBeVisible()
        expect(rowValue(hashed, 'Display')).toBe(`Polaris Guild/BlakeTwo256 ${shortHash(hashOf('sub', 1))}`)

        const namelessSub = sectionOf(canvasElement, 'nameless-sub')
        expect(within(namelessSub).getByText('No direct identity')).toBeVisible()
        expect(rowValue(namelessSub, 'Display')).toBe('—')

        const namelessSuper = sectionOf(canvasElement, 'nameless-super')
        const superAddr = ss58Encode(PEOPLE[0].id, CHAIN.ss58)
        expect(within(namelessSuper).getByText('No direct identity')).toBeVisible()
        expect(rowValue(namelessSuper, 'Display')).toBe('—')
        expect(within(namelessSuper).getByRole('link', {name: shortAddr(superAddr)})).toHaveAttribute('href', `/account/${superAddr}`)
    }),
}
