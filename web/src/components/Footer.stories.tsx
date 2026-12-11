import type {Meta, StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {CONFIG} from '@/lib/config'
import {expectFits} from '../../.storybook/fit'
import Footer from './Footer'

const meta = {title: 'Components/Footer', component: Footer, parameters: {layout: 'fullscreen'}} satisfies Meta<typeof Footer>
export default meta
type Story = StoryObj<typeof meta>

export const CopyrightAndSocialLinks: Story = {
    play: async ({canvas}) => {
        const footer = canvas.getByRole('contentinfo')
        expectFits(footer, footer.firstElementChild!)
        expect(within(footer).getByText('© 2026 Numen Network')).toBeVisible()

        const links = within(footer).getAllByRole('link')
        expect(links.map(a => [a.getAttribute('aria-label'), a.getAttribute('href'), a.getAttribute('target'), a.getAttribute('rel')])).toEqual([
            ['GitHub', CONFIG.socials.github, '_blank', 'noopener'],
            ['Discord', CONFIG.socials.discord, '_blank', 'noopener'],
            ['X', CONFIG.socials.x, '_blank', 'noopener'],
            ['Telegram', CONFIG.socials.telegram, '_blank', 'noopener'],
            ['Bitcointalk', CONFIG.socials.bitcointalk, '_blank', 'noopener'],
            ['YouTube', CONFIG.socials.youtube, '_blank', 'noopener'],
        ])
        for (const link of links) {
            const rect = link.getBoundingClientRect()
            expect(rect.left).toBeGreaterThanOrEqual(0)
            expect(rect.right).toBeLessThanOrEqual(document.documentElement.clientWidth)
        }
    },
}
