import {expect, within} from 'storybook/test'
import {castFromSnapshots, metadataAction} from '../../../../../mock/fixtures/governance.js'
import {tabCount} from '../../../../.storybook/fit'
import {pageMeta} from '../../../../.storybook/page'
import {specVersions} from '../../../../.storybook/specVersions'
import ReferendumPage from './page'
import {curated, story, withPlay} from './page.stories.helpers'

export default {title: 'Pages/Referendum/Tabs', ...pageMeta(ReferendumPage)}

const CODE_HASH = '0x4b2de8bf7b0bcaf5f7602da227f713c225a173a6e8ea67dab35ece191a7dacb0'
const v10100 = specVersions().find(v => v.specVersion === 10100)!
const upgradeRef = {
    ...curated(6),
    proposalPallet: 'Prime',
    proposalMethod: 'upgrade',
    proposalRuntime: {id: CODE_HASH, specName: v10100.specName, specVersion: v10100.specVersion, implVersion: 1, transactionVersion: 1, metadata: v10100.metadata},
}

const texts = [
    metadataAction(990_500, 4, 'MetadataSet', {title: curated(6).title}),
    metadataAction(975_100, 3, 'MetadataCleared'),
    metadataAction(960_020, 2, 'MetadataSet', {title: 'Fund the medium spender pilot'}),
]

const tabSlugs = (strip: ReturnType<typeof within>) => strip.getAllByRole('link').map((tab: HTMLElement) => new URL(tab.getAttribute('href')!, 'http://x').searchParams.get('tab'))

export const EveryTab = withPlay(story(upgradeRef, '', castFromSnapshots(curated(6)), texts), async ({canvas, canvasElement}) => {
    const strip = within(canvas.getByRole('navigation', {name: 'Referendum'}))
    expect(tabSlugs(strip)).toEqual(['call', 'upgrade', 'metadata', 'text', 'timeline', 'votes', 'curves', 'statistics'])
    expect(strip.getByRole('link', {name: /^Call/})).toHaveAttribute('aria-current', 'page')
    expect(['text', 'timeline', 'votes'].map(slug => tabCount(canvasElement, slug))).toEqual(['3', '4', '5'])
})

export const ActiveUpgradeTab = withPlay(
    story(upgradeRef, 'upgrade', {
        referendums: ({where}: {where?: {index_eq?: number}}) => (where?.index_eq != null ? [upgradeRef] : []),
    }),
    async ({canvas}) => {
        const strip = within(canvas.getByRole('navigation', {name: 'Referendum'}))
        expect(tabSlugs(strip)).toEqual(['call', 'upgrade', 'metadata', 'text', 'timeline', 'votes', 'curves', 'statistics'])
        expect(strip.getByRole('link', {current: 'page'})).toHaveAccessibleName(/^Upgrade/)
    }
)

export const NoUpgradeTab = withPlay(story(curated(2), 'upgrade'), async ({canvas, canvasElement}) => {
    const strip = within(canvas.getByRole('navigation', {name: 'Referendum'}))
    expect(strip.queryByRole('link', {name: /^Upgrade/})).toBeNull()
    expect(strip.getByRole('link', {current: 'page'})).toHaveAccessibleName(/^Call/)
    expect(['text', 'timeline', 'votes'].map(slug => tabCount(canvasElement, slug))).toEqual(['0', '6', '0'])
})
