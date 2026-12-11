import {useState} from 'react'
import type {Meta, StoryObj} from '@storybook/nextjs-vite'
import {http, HttpResponse} from 'msw'
import {expect, fn, waitFor, within} from 'storybook/test'
import {svgDataUri} from '../../.storybook/nftMetadata'
import NftMedia from './NftMedia'

const ART = svgDataUri('Stone #42', '#0891b2')
const BROKEN = 'https://nft.test/broken-preview.png'

const meta = {
    title: 'Components/NftMedia',
    parameters: {
        msw: [http.get(BROKEN, () => new HttpResponse(null, {status: 404}))],
    },
} satisfies Meta
export default meta
type Story = StoryObj<typeof meta>

export const States: Story = {
    render: () => (
        <div className="space-y-6">
            <div data-section="thumb">
                <div className="mb-2 text-xs font-medium text-muted-foreground">Thumb</div>
                <div className="flex flex-wrap items-center gap-3">
                    <NftMedia variant="thumb" src={ART} alt="Loaded thumb" />
                    <NftMedia variant="thumb" src={null} alt="Loading thumb" loading />
                    <NftMedia variant="thumb" src={null} alt="Empty thumb" />
                    <NftMedia variant="thumb" src={null} alt="Failed thumb" failed />
                    <div data-case="thumb-broken">
                        <NftMedia variant="thumb" src={BROKEN} alt="Broken thumb" />
                    </div>
                    <div data-case="thumb-fallback">
                        <NftMedia variant="thumb" src={null} alt="Thumb fallback" fallbackLabel="Hidden on thumb" />
                    </div>
                </div>
            </div>
            <div data-section="card">
                <div className="mb-2 text-xs font-medium text-muted-foreground">Card</div>
                <div className="grid max-w-3xl grid-cols-2 gap-3 sm:grid-cols-5">
                    <div className="overflow-hidden rounded-lg border bg-card">
                        <NftMedia variant="card" src={ART} alt="Loaded card" />
                    </div>
                    <div className="overflow-hidden rounded-lg border bg-card">
                        <NftMedia variant="card" src={null} alt="Loading card" loading />
                    </div>
                    <div className="overflow-hidden rounded-lg border bg-card">
                        <NftMedia variant="card" src={null} alt="Empty card" />
                    </div>
                    <div className="overflow-hidden rounded-lg border bg-card">
                        <NftMedia variant="card" src={null} alt="Failed card" failed />
                    </div>
                    <div data-case="card-broken" className="overflow-hidden rounded-lg border bg-card">
                        <NftMedia variant="card" src={BROKEN} alt="Broken card" />
                    </div>
                </div>
            </div>
            <div data-section="detail">
                <div className="mb-2 text-xs font-medium text-muted-foreground">Detail</div>
                <div className="grid max-w-3xl grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
                    <div className="overflow-hidden rounded-lg border bg-card">
                        <NftMedia variant="detail" src={ART} alt="Loaded detail" />
                    </div>
                    <div className="overflow-hidden rounded-lg border bg-card">
                        <NftMedia variant="detail" src={null} alt="Loading detail" loading />
                    </div>
                    <div data-case="detail-empty" className="overflow-hidden rounded-lg border bg-card">
                        <NftMedia variant="detail" src={null} alt="Empty detail" />
                    </div>
                    <div className="overflow-hidden rounded-lg border bg-card">
                        <NftMedia variant="detail" src={null} alt="Failed detail" failed />
                    </div>
                    <div data-case="detail-broken" className="overflow-hidden rounded-lg border bg-card">
                        <NftMedia variant="detail" src={BROKEN} alt="Broken detail" />
                    </div>
                </div>
            </div>
            <div data-section="fallback">
                <div className="mb-2 text-xs font-medium text-muted-foreground">Fallback labels</div>
                <div className="grid max-w-2xl grid-cols-2 gap-3 sm:grid-cols-4">
                    <div data-case="fallback-empty" className="overflow-hidden rounded-lg border bg-card">
                        <NftMedia variant="card" src={null} alt="Empty with label" fallbackLabel="No artwork" />
                    </div>
                    <div data-case="fallback-failed" className="overflow-hidden rounded-lg border bg-card">
                        <NftMedia variant="card" src={null} alt="Failed with label" failed fallbackLabel="Metadata unavailable" />
                    </div>
                    <div data-case="fallback-broken" className="overflow-hidden rounded-lg border bg-card">
                        <NftMedia variant="card" src={BROKEN} alt="Broken with label" fallbackLabel="Ignored when broken" />
                    </div>
                    <div data-case="failed-with-src" className="overflow-hidden rounded-lg border bg-card">
                        <NftMedia variant="card" src={ART} alt="Failed overrides src" failed />
                    </div>
                </div>
            </div>
        </div>
    ),
    play: async ({canvasElement}) => {
        const thumb = canvasElement.querySelector<HTMLElement>('[data-section="thumb"]')!
        await expect(within(thumb).getByAltText('Loaded thumb')).toBeVisible()
        expect(thumb.querySelector('[aria-busy="true"]')).not.toBeNull()
        const thumbBroken = thumb.querySelector<HTMLElement>('[data-case="thumb-broken"]')!
        thumbBroken.scrollIntoView()
        await waitFor(() => expect(thumbBroken.querySelector('.lucide-image-off')).not.toBeNull())
        expect(thumbBroken.textContent).toBe('')
        expect(thumb.querySelector<HTMLElement>('[data-case="thumb-fallback"]')!.textContent).toBe('')

        const card = canvasElement.querySelector<HTMLElement>('[data-section="card"]')!
        await expect(within(card).getByAltText('Loaded card')).toBeVisible()
        expect(card.querySelector('[aria-busy="true"]')).not.toBeNull()
        await expect(within(card).getByText('Failed to load')).toBeVisible()
        card.querySelector<HTMLElement>('[data-case="card-broken"]')!.scrollIntoView()
        await waitFor(() => expect(within(card).getByText('Failed to load image')).toBeVisible())

        const detail = canvasElement.querySelector<HTMLElement>('[data-section="detail"]')!
        detail.scrollIntoView()
        await expect(within(detail).getByAltText('Loaded detail')).toBeVisible()
        expect(detail.querySelector('[aria-busy="true"]')).not.toBeNull()
        const detailEmpty = detail.querySelector<HTMLElement>('[data-case="detail-empty"]')!
        expect(detailEmpty.querySelector('.lucide-image')).toHaveClass('size-9')
        expect(detailEmpty.textContent).toBe('')
        await expect(within(detail).getByText('Failed to load')).toBeVisible()
        detail.querySelector<HTMLElement>('[data-case="detail-broken"]')!.scrollIntoView()
        await waitFor(() => expect(within(detail).getByText('Failed to load image')).toBeVisible())

        const fallback = canvasElement.querySelector<HTMLElement>('[data-section="fallback"]')!
        fallback.scrollIntoView()
        await expect(within(fallback.querySelector<HTMLElement>('[data-case="fallback-empty"]')!).getByText('No artwork')).toBeVisible()
        await expect(within(fallback.querySelector<HTMLElement>('[data-case="fallback-failed"]')!).getByText('Metadata unavailable')).toBeVisible()
        const fallbackBroken = fallback.querySelector<HTMLElement>('[data-case="fallback-broken"]')!
        fallbackBroken.scrollIntoView()
        await waitFor(() => expect(within(fallbackBroken).getByText('Failed to load image')).toBeVisible())
        expect(within(fallbackBroken).queryByText('Ignored when broken')).toBeNull()
        const failedWithSrc = fallback.querySelector<HTMLElement>('[data-case="failed-with-src"]')!
        expect(within(failedWithSrc).queryByAltText('Failed overrides src')).toBeNull()
        await expect(within(failedWithSrc).getByText('Failed to load')).toBeVisible()
    },
}

const onImageError = fn()
const onImageLoad = fn()

// swapping from a broken url to a valid one clears the error without remounting
export const RecoveryAndCallbacks: Story = {
    beforeEach: () => {
        onImageError.mockClear()
        onImageLoad.mockClear()
    },
    render: () => {
        const [src, setSrc] = useState(BROKEN)
        return (
            <div className="max-w-xs space-y-3">
                <div className="overflow-hidden rounded-lg border bg-card">
                    <NftMedia variant="detail" src={src} alt="Recoverable artwork" onImageError={onImageError} onImageLoad={onImageLoad} />
                </div>
                <button type="button" onClick={() => setSrc(prev => (prev === BROKEN ? ART : BROKEN))} className="rounded-md border bg-card px-3 py-1.5 text-xs font-medium hover:bg-accent">
                    Swap source
                </button>
            </div>
        )
    },
    play: async ({canvas, userEvent}) => {
        await waitFor(() => expect(canvas.getByText('Failed to load image')).toBeVisible())
        await expect(onImageError).toHaveBeenCalledWith(BROKEN)
        await expect(onImageLoad).not.toHaveBeenCalled()

        await userEvent.click(canvas.getByRole('button', {name: 'Swap source'}))
        await waitFor(() => expect(canvas.getByAltText('Recoverable artwork')).toBeVisible())
        await waitFor(() => expect(onImageLoad).toHaveBeenCalledWith(ART))
        expect(canvas.queryByText('Failed to load image')).toBeNull()
    },
}
