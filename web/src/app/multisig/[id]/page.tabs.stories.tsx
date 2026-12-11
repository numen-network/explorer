import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {tabCount} from '../../../../.storybook/fit'
import {pageMeta} from '../../../../.storybook/page'
import MultisigOpPage from './page'
import {defaultBatch, detail, makeOp, OP_SIGNATORIES} from './page.stories.helpers'

export default {title: 'Pages/Multisig/Tabs', ...pageMeta(MultisigOpPage)}

const batch = defaultBatch()
const executedOp = makeOp({
    status: 'MultisigExecuted',
    threshold: 3,
    approvals: OP_SIGNATORIES.slice(0, 3),
    result: {__kind: 'Ok'},
    call: batch.call,
})

export const EveryTab: StoryObj = {
    ...detail(executedOp, {calls: batch.calls}),
    play: async ({canvas, canvasElement}) => {
        const nav = canvas.getByRole('navigation', {name: 'Multisig'})
        expect(within(nav).getByRole('link', {current: 'page'})).toHaveAccessibleName(/^Call$/)
        expect(within(nav).getAllByRole('link').map(l => l.getAttribute('href'))).toEqual([
            `/multisig/${executedOp.id}?tab=call`,
            `/multisig/${executedOp.id}?tab=timeline`,
        ])
        expect(tabCount(canvasElement, 'timeline')).toBe('3')
    },
}

export const TimelineOpen: StoryObj = {
    ...detail(executedOp, {calls: batch.calls, tab: 'timeline'}),
    play: async ({canvas, canvasElement}) => {
        const nav = canvas.getByRole('navigation', {name: 'Multisig'})
        expect(within(nav).getByRole('link', {current: 'page'})).toHaveAccessibleName(/^Timeline/)
        expect(tabCount(canvasElement, 'timeline')).toBe('3')
    },
}

export const EmptyTimeline: StoryObj = {
    ...detail(makeOp({status: 'NewMultisig', timeline: []}), {tab: 'timeline'}),
    play: async ({canvas, canvasElement}) => {
        const nav = canvas.getByRole('navigation', {name: 'Multisig'})
        expect(within(nav).getByRole('link', {current: 'page'})).toHaveAccessibleName(/^Timeline/)
        expect(tabCount(canvasElement, 'timeline')).toBe('0')
    },
}

// an unrecognised tab falls back to Call
export const UnknownTabFallsBack: StoryObj = {
    ...detail(executedOp, {calls: batch.calls, tab: 'bogus'}),
    play: async ({canvas}) => {
        const nav = canvas.getByRole('navigation', {name: 'Multisig'})
        expect(within(nav).getByRole('link', {current: 'page'})).toHaveAccessibleName(/^Call$/)
    },
}
