import {defineConfig, devices} from '@playwright/test'

const url = 'http://127.0.0.1:4173'

export default defineConfig({
	testDir: './tests',
	fullyParallel: true,
	forbidOnly: Boolean(process.env.CI),
	workers: 4,
	use: {
		baseURL: url,
		trace: 'retain-on-failure',
	},
	webServer: {
		command: 'python3 -m http.server 4173 --bind 127.0.0.1',
		url,
		stderr: 'ignore',
	},
	projects: [
		{name: 'desktop-chromium', use: devices['Desktop Chrome'], testIgnore: '**/phone.spec.js'},
		{name: 'desktop-firefox', use: devices['Desktop Firefox'], testIgnore: '**/phone.spec.js'},
		{name: 'android-chromium', use: devices['Pixel 7']},
		{name: 'iphone-webkit', use: devices['iPhone 13 Mini']},
	],
})
