import type {Meta, StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import type {RegistrarRow} from '@/lib/gql'
import {CHAIN, REGISTRARS} from '../../../../mock/fixtures/accounts.js'
import {squidId} from '../../../../mock/fixtures.js'
import {all, cardsFit, expectFits, expectWholeWords} from '../../../.storybook/fit'
import {RegistrarTile} from './Registrar'

const meta = {title: 'Pages/Account/Registrar | Current'} satisfies Meta
export default meta
type Story = StoryObj<typeof meta>

const seat = (index: number, traits: Partial<RegistrarRow> = {}) => ({...(REGISTRARS as RegistrarRow[]).find(r => r.index === index)!, ...traits})

const figure = (root: HTMLElement, label: string) => [...root.querySelectorAll('[data-slot=card-description]')].find(d => d.textContent === label)!.nextElementSibling as HTMLElement

const sectionOf = (root: HTMLElement, key: string) => root.querySelector<HTMLElement>(`[data-case="${key}"]`)!

const LATEST = squidId(640_100, 1)

export const TileStates: Story = {
    render: () => (
        <div className="space-y-6">
            <section data-case="active" className="space-y-2">
                <div className="text-xs font-medium text-muted-foreground">Active seat with extrinsic link, grouped pending count, and added block</div>
                <RegistrarTile r={seat(2)} chain={CHAIN} pending={1_204} latestExtrinsic={LATEST} />
            </section>
            <section data-case="block-fallback" className="space-y-2">
                <div className="text-xs font-medium text-muted-foreground">Last judgement falls back to block link when no extrinsic</div>
                <RegistrarTile r={seat(2)} chain={CHAIN} pending={1} latestExtrinsic={null} />
            </section>
            <section data-case="genesis" className="space-y-2">
                <div className="text-xs font-medium text-muted-foreground">Genesis seat with no added block</div>
                <RegistrarTile r={seat(0)} chain={CHAIN} pending={0} latestExtrinsic={LATEST} />
            </section>
            <section data-case="never-judged" className="space-y-2">
                <div className="text-xs font-medium text-muted-foreground">Never judged seat</div>
                <RegistrarTile r={seat(5, {givenCount: 0, lastJudgementBlock: null, lastJudgementAt: null})} chain={CHAIN} pending={0} latestExtrinsic={null} />
            </section>
            <section data-case="null-fee" className="space-y-2">
                <div className="text-xs font-medium text-muted-foreground">Retired or unset fee (null)</div>
                <RegistrarTile r={seat(3)} chain={CHAIN} pending={0} latestExtrinsic={null} />
            </section>
            <section data-case="zero-fee" className="space-y-2">
                <div className="text-xs font-medium text-muted-foreground">Zero fee seat</div>
                <RegistrarTile r={seat(4, {fee: '0'})} chain={CHAIN} pending={0} latestExtrinsic={LATEST} />
            </section>
        </div>
    ),
    play: all(cardsFit, async ({canvasElement}) => {
        const titles = [...canvasElement.querySelectorAll('[data-slot=card-title]')]
        expectFits(...titles)
        expectWholeWords(...titles)

        const active = sectionOf(canvasElement, 'active')
        expect(figure(active, 'Registrar').textContent).toBe('#2')
        expect(figure(active, 'Fee').textContent).toBe('12 NUMN')
        expect(figure(active, 'Requests received').textContent).toBe('106')
        expect(figure(active, 'Judgements given').textContent).toBe('96')
        expect(figure(active, 'Pending').textContent).toBe('1,204')
        const extLink = within(figure(active, 'Last judgement')).getByRole('link')
        expect(extLink.textContent).toBe('640100-1')
        expect(extLink).toHaveAttribute('href', '/extrinsic/640100-1')
        const addedLink = within(figure(active, 'Added')).getByRole('link')
        expect(addedLink.textContent).toBe('#202,000')
        expect(addedLink).toHaveAttribute('href', '/block/202000')

        const blockFallback = sectionOf(canvasElement, 'block-fallback')
        expect(within(figure(blockFallback, 'Last judgement')).getByRole('link')).toHaveAttribute('href', expect.stringMatching(/^\/block\/\d+$/))

        const genesis = sectionOf(canvasElement, 'genesis')
        expect(figure(genesis, 'Registrar').textContent).toBe('#0')
        expect(figure(genesis, 'Added').textContent).toBe('—')

        const neverJudged = sectionOf(canvasElement, 'never-judged')
        expect(figure(neverJudged, 'Judgements given').textContent).toBe('0')
        expect(figure(neverJudged, 'Last judgement').textContent).toBe('—')

        const nullFee = sectionOf(canvasElement, 'null-fee')
        expect(figure(nullFee, 'Registrar').textContent).toBe('#3')
        expect(figure(nullFee, 'Fee').textContent).toBe('—')

        const zeroFee = sectionOf(canvasElement, 'zero-fee')
        expect(figure(zeroFee, 'Registrar').textContent).toBe('#4')
        expect(figure(zeroFee, 'Fee').textContent).toBe('0 NUMN')
    }),
}
