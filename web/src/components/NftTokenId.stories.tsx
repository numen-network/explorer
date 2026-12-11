import type {Meta, StoryObj} from '@storybook/nextjs-vite'
import type {ReactNode} from 'react'
import {expect, screen, waitFor, within} from 'storybook/test'
import {UINT256_MAX} from '@/lib/nft'
import {expectFits} from '../../.storybook/fit'
import NftTokenId from './NftTokenId'

const meta = {title: 'Components/NftTokenId'} satisfies Meta
export default meta
type Story = StoryObj<typeof meta>

const FOURTEEN = '12345678901234'
const FIFTEEN = '123456789012345'
const MAX_ID = UINT256_MAX.toString()

function Row({label, testId, children}: {label: string; testId: string; children: ReactNode}) {
    return (
        <div className="grid grid-cols-1 items-center gap-x-4 gap-y-1 py-2.5 text-sm sm:grid-cols-[200px_minmax(0,1fr)]">
            <span className="text-xs text-muted-foreground">{label}</span>
            <div data-testid={testId} className="min-w-0">
                {children}
            </div>
        </div>
    )
}

export const States: Story = {
    render: () => (
        <div className="divide-y rounded-lg border bg-card px-4 py-1">
            <Row label="short text" testId="short-text">
                <NftTokenId tokenId="42" />
            </Row>
            <Row label="short link" testId="short-link">
                <NftTokenId tokenId="42" href="/nft/0xabc/42" />
            </Row>
            <Row label="14-digit boundary (unshortened)" testId="fourteen">
                <NftTokenId tokenId={FOURTEEN} />
            </Row>
            <Row label="15-digit boundary (shortened)" testId="fifteen">
                <NftTokenId tokenId={FIFTEEN} />
            </Row>
            <Row label="uint256 max link" testId="max-link">
                <NftTokenId tokenId={MAX_ID} href={`/nft/0xabc/${MAX_ID}`} />
            </Row>
            <Row label="unprefixed long id" testId="no-prefix">
                <NftTokenId tokenId={MAX_ID} prefix={false} />
            </Row>
        </div>
    ),
    play: async ({canvas, canvasElement, userEvent}) => {
        expectFits(...canvasElement.querySelectorAll('[data-testid]'))

        const shortText = canvas.getByTestId('short-text')
        expect(shortText).toHaveTextContent('#42')
        expect(within(shortText).queryByRole('link')).toBeNull()
        await userEvent.hover(shortText.firstElementChild!)
        expect(screen.queryByRole('tooltip')).toBeNull()
        await userEvent.unhover(shortText.firstElementChild!)

        const shortLink = within(canvas.getByTestId('short-link')).getByRole('link')
        expect(shortLink).toHaveTextContent('#42')
        expect(shortLink).toHaveAttribute('href', '/nft/0xabc/42')
        await userEvent.hover(shortLink)
        expect(screen.queryByRole('tooltip')).toBeNull()
        await userEvent.unhover(shortLink)

        const fourteen = canvas.getByTestId('fourteen')
        expect(fourteen).toHaveTextContent(`#${FOURTEEN}`)
        await userEvent.hover(fourteen.firstElementChild!)
        expect(screen.queryByRole('tooltip')).toBeNull()
        await userEvent.unhover(fourteen.firstElementChild!)

        const fifteen = canvas.getByTestId('fifteen')
        expect(fifteen).toHaveTextContent('#123456…012345')
        await userEvent.hover(fifteen.firstElementChild!)
        await expect(await screen.findByRole('tooltip')).toHaveTextContent(`#${FIFTEEN}`)
        await userEvent.unhover(fifteen.firstElementChild!)
        await waitFor(() => expect(screen.queryByRole('tooltip')).toBeNull())

        const maxLink = within(canvas.getByTestId('max-link')).getByRole('link')
        expect(maxLink).toHaveTextContent('#115792…639935')
        expect(maxLink).toHaveAttribute('href', `/nft/0xabc/${MAX_ID}`)
        await userEvent.hover(maxLink)
        await expect(await screen.findByRole('tooltip')).toHaveTextContent(`#${MAX_ID}`)
        await userEvent.unhover(maxLink)
        await waitFor(() => expect(screen.queryByRole('tooltip')).toBeNull())

        const noPrefix = canvas.getByTestId('no-prefix')
        expect(noPrefix).toHaveTextContent('115792…639935')
        await userEvent.hover(noPrefix.firstElementChild!)
        await expect(await screen.findByRole('tooltip')).toHaveTextContent(MAX_ID)
        await userEvent.unhover(noPrefix.firstElementChild!)
    },
}
