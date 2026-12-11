import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, spyOn, waitFor, within} from 'storybook/test'
import {all, type Play, drawnCanvases, drawnFaces, expectArrowsWalkToEnd, expectInContentBox, expectOneLine, expectShortHashes} from '../../.storybook/fit'
import {pageMeta, pageStory} from '../../.storybook/page'
import Home from './page'
import {PROTOCOL, V1, V2, expectBlockCardsFit, far, firstBlock, genesisOnly, home, many, mixedProtocols, railOf} from './page.stories.helpers'

export default {title: 'Pages/Home/Latest blocks', ...pageMeta(Home)}

const cardsIn = (root: HTMLElement) => [...railOf(root).querySelectorAll<HTMLElement>('[data-slot=card]')]

// each block card keeps its object clear of the padding and its protocol on one line
const railObjectsFit: Play = async ({canvasElement}) => {
    const rail = railOf(canvasElement)
    for (const object of await drawnCanvases(rail, 5)) expectInContentBox(object.closest('[data-slot=card]')!, object)
    expectOneLine(...within(rail).getAllByText(PROTOCOL))
}

// each block card shortens its own hash and its object's the same way
const railHashes: Play = async ({canvasElement}) => {
    const rail = railOf(canvasElement)
    expectShortHashes(...[...rail.querySelectorAll('[data-slot=badge]'), ...within(rail).getAllByText(/^OBJ /)].map(el => el.textContent!))
}

const narrow = () => !matchMedia('(width >= 64rem)').matches

// the cards keep to one row at every width, scrolling sideways below lg
const railScrolls: Play = async ({canvasElement}) => {
    const cards = cardsIn(canvasElement)
    const strip = cards[0].parentElement!
    await expect(new Set(cards.map(card => card.getBoundingClientRect().top)).size).toBe(1)
    await expect(strip.scrollWidth > strip.clientWidth).toBe(narrow())
}

// below lg the arrows walk the cards to the last one. lg up fits every card, with no arrows
const railArrows: Play = async ({canvasElement}) => {
    const rail = railOf(canvasElement)
    if (narrow()) {
        const strip = cardsIn(canvasElement)[0].parentElement!
        await expectArrowsWalkToEnd(rail, strip, 4)
        strip.scrollLeft = 0
        return
    }
    await expect(within(rail).queryAllByRole('button', {name: /^Scroll /})).toHaveLength(0)
}

export const Empty: StoryObj = {
    ...pageStory(home(genesisOnly)),
    play: async ({canvasElement}) => expect(within(railOf(canvasElement)).getByText('No mined blocks yet.')).toBeVisible(),
}

export const One: StoryObj = {
    ...pageStory(home(firstBlock)),
    play: async ({canvasElement}) => expect(cardsIn(canvasElement).map(card => within(card).getByRole('link', {name: /^#/}).textContent)).toEqual(['#1']),
}

export const Many: StoryObj = {
    ...pageStory(home(many)),
    play: all(
        async ({canvasElement}) => {
            expectBlockCardsFit(canvasElement)
            expect(within(railOf(canvasElement)).getByRole('link', {name: /View all/})).toHaveAttribute('href', '/blocks')
        },
        railObjectsFit,
        railHashes,
        railScrolls,
        railArrows
    ),
}

export const DownloadObj: StoryObj = {
    ...pageStory(home(firstBlock)),
    play: async ({canvasElement, userEvent}) => {
        let capturedBlob: Blob | null = null
        let capturedName = ''
        const createUrl = URL.createObjectURL.bind(URL)
        const urlSpy = spyOn(URL, 'createObjectURL').mockImplementation((obj: Blob | MediaSource) => {
            if (obj instanceof Blob) capturedBlob = obj
            return createUrl(obj)
        })
        const clickSpy = spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
            capturedName = this.download
        })
        try {
            await userEvent.click(within(cardsIn(canvasElement)[0]).getByRole('button', {name: 'download obj'}))
            await waitFor(() => expect(capturedName).toBe('block-1.obj'))
            expect(capturedBlob).not.toBeNull()
            expect(capturedBlob!.type).toBe('model/obj')
            const lines = (await capturedBlob!.text()).trim().split('\n')
            expect(lines.filter(l => l.startsWith('v '))).toHaveLength(6)
            expect(lines.filter(l => l.startsWith('f '))).toHaveLength(8)
            expect(lines[0]).toBe('v 1 0 0')
            expect(lines[6]).toBe('f 1 3 5')
        } finally {
            clickSpy.mockRestore()
            urlSpy.mockRestore()
        }
    },
}

export const MixedProtocols: StoryObj = {
    ...pageStory(mixedProtocols),
    play: async ({canvasElement}) => expect(await drawnFaces(railOf(canvasElement), 5)).toEqual([V2, V2, V1, V1, V1].map(t => t.faceCount)),
}

// the widest figures a block card holds, nine digit heights and counts up to five digits
export const Extremes: StoryObj = {
    ...pageStory(home(far)),
    play: async ({canvas, canvasElement}) => {
        expectBlockCardsFit(canvasElement)
        const minerRow = within(cardsIn(canvasElement)[0]).getByText('Miner').parentElement!
        expect(minerRow).toHaveTextContent(/^Miner—$/)
        expect(within(minerRow).queryByRole('link')).toBeNull()
        for (const count of ['Extrinsics 1,234', 'Events 98,765']) await expect(canvas.getAllByText(count)).toHaveLength(5)
    },
}
