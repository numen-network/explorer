import type {StoryObj} from '@storybook/nextjs-vite'
import {expect} from 'storybook/test'
import {shortHash} from '@/lib/format'
import {hashOf} from '../../../../mock/fixtures.js'
import {expectFits} from '../../../.storybook/fit'
import {pageMeta} from '../../../.storybook/page'
import SearchPage from './page'
import {results} from './page.stories.helpers'

export default {title: 'Pages/Search/Preimages', ...pageMeta(SearchPage)}

const PREIMAGE_H1 = hashOf('preimage', 1)
const PREIMAGE_H2 = hashOf('preimage', 2)
const PREIMAGE_H3 = hashOf('preimage', 3)

export const EveryStatus: StoryObj = {
    ...results('treasury', [], [], {tab: 'preimages'}, [], [], [], {
        preimages: [
            {id: '0000010000-00000-000001', hash: PREIMAGE_H1, status: 'Unrequested', title: 'Treasury report Q4', kind: 'Text'},
            {id: '0000010000-00000-000002', hash: PREIMAGE_H2, status: 'Requested', title: null, kind: 'Call'},
            {id: '0000010000-00000-000003', hash: PREIMAGE_H3, status: 'Cleared', title: 'Cleared treasury draft', kind: 'Text'},
        ],
        preimagesConnection: {totalCount: 3},
    }),
    play: async ({canvas, canvasElement}) => {
        const links = [...canvasElement.querySelectorAll<HTMLAnchorElement>('a[href^="/preimages?"]')]
        expect(links.map(a => a.getAttribute('href'))).toEqual([
            `/preimages?q=${PREIMAGE_H1}`,
            `/preimages?q=${PREIMAGE_H2}`,
            `/preimages?q=${PREIMAGE_H3}`,
        ])
        expect(canvas.getByText('Unrequested')).toBeVisible()
        expect(canvas.getByText('Requested')).toBeVisible()
        expect(canvas.getByText('Cleared')).toBeVisible()
        expect(links[0].querySelector('mark')?.textContent).toBe('Treasury')
        expect(links[1].querySelector('mark')).toBeNull()
        expect(links[1].children[1].textContent).toBe(shortHash(PREIMAGE_H2))
        expect(links[2].querySelector('mark')?.textContent).toBe('treasury')
        expectFits(...links)
    },
}
