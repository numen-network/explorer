import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, screen, within} from 'storybook/test'
import {shortHash} from '@/lib/format'
import {HEAD, hashOf} from '../../../../../mock/fixtures.js'
import {DIGEST, mined, timestampSet} from '../../../../../mock/fixtures/blocks.js'
import {columnTexts, tabPanel} from '../../../../.storybook/fit'
import {pageMeta} from '../../../../.storybook/page'
import BlockPage from './page'
import {detail, genesis} from './page.stories.helpers'

export default {title: 'Pages/Block/Logs', ...pageMeta(BlockPage)}

const UPGRADE = mined(HEAD - 240, [timestampSet])
const ONE_LOG = {...UPGRADE, block: {...UPGRADE.block, logs: UPGRADE.block.logs.slice(0, 1)}}
const grandpa = [0, 1, 2, 3].map(i => hashOf('grandpa', i))
// Consensus digest (0x04) with non-printable engine bytes [0x00, 'a', 0x7f, 'b'] and 2-byte payload 0xcafe
const NON_PRINTABLE_ENGINE = '0x0400617f6208cafe'
const WEIRD_LOGS = {
    ...UPGRADE,
    block: {
        ...UPGRADE.block,
        logs: [
            ...UPGRADE.block.logs,
            DIGEST.grandpaChange(grandpa),
            NON_PRINTABLE_ENGINE,
            DIGEST.other('numen node 1.4.2'),
            DIGEST.runtimeUpdated,
            DIGEST.unknown(7),
            DIGEST.truncated,
        ],
    },
}

export const One: StoryObj = {
    ...detail(ONE_LOG, {tab: 'logs'}),
    play: async ({canvasElement}) => {
        const table = within(tabPanel(canvasElement, 'Block contents')).getByRole('table')
        expect(columnTexts(table, 'Type')).toEqual(['PreRuntime'])
        expect(columnTexts(table, 'Engine')).toEqual(['pow_'])
        expect(columnTexts(table, 'Data')).toEqual([shortHash(UPGRADE.block.author.id)])
    },
}

export const EveryKind: StoryObj = {
    ...detail(WEIRD_LOGS, {tab: 'logs'}),
    play: async ({canvasElement, userEvent}) => {
        const table = within(tabPanel(canvasElement, 'Block contents')).getByRole('table')
        expect(columnTexts(table, 'Type')).toEqual(['PreRuntime', 'Consensus', 'Seal', 'Consensus', 'Consensus', 'Other', 'Runtime updated', 'Unknown 7', 'Raw'])
        expect(columnTexts(table, 'Engine')).toEqual(['pow_', 'fron', 'pow_', 'FRNK', '.a.b', '—', '—', '—', '—'])
        const data = columnTexts(table, 'Data')
        expect(data[0]).toBe(shortHash(UPGRADE.block.author.id))
        expect(data[4]).toBe('0xcafe')
        expect(data[6]).toBe('0x')
        expect(data[7]).toBe('0xdeadbeef')
        expect(data[8]).toBe(shortHash(DIGEST.truncated))

        const firstData = table.querySelector('tbody tr td:nth-child(4) span') as HTMLElement
        firstData.scrollIntoView({block: 'nearest', inline: 'nearest'})
        await userEvent.hover(firstData)
        await expect(await screen.findByRole('tooltip')).toHaveTextContent(UPGRADE.block.author.id)
        await userEvent.unhover(firstData)
    },
}

export const EmptyGenesis = genesis('logs')
