/**
 * ThemeTab - Theme selection and customization tab
 *
 * Displays grouped theme buttons (dark/light/vibe) with Tab key navigation,
 * plus the custom theme builder. Self-sources theme settings from useSettings().
 */

import React, { useRef, useEffect, useState } from 'react';
import { Moon, Sun, SunMoon, Sparkles, Check, Lightbulb } from 'lucide-react';
import { useSettings } from '../../../hooks';
import { CustomThemeBuilder } from '../../CustomThemeBuilder';
import { SettingsSectionHeading } from '../SettingsSectionHeading';
import { SectionCard } from './DisplayTab/components/SectionCard';
import { ToggleSettingRow } from './DisplayTab/components/ToggleSettingRow';
import { Slider } from '../../widgets';
import {
	GLOSS_LEVELS,
	GLOSS_LEVEL_META,
	asGlossLevel,
	glossLevelAtIndex,
	glossLevelIndex,
} from '../../../../shared/themeGloss';
import type { Theme, ThemeId } from '../../../types';
import { useTranslate } from '../../../i18n/translate';

/** Stop names for the gloss slider, in ladder order. Derived so a new level cannot be added without a name. */
const GLOSS_TICK_LABELS = GLOSS_LEVELS.map((level) => GLOSS_LEVEL_META[level].label);

export interface ThemeTabProps {
	theme: Theme;
	themes: Record<string, Theme>;
	onThemeImportError?: (message: string) => void;
	onThemeImportSuccess?: (message: string) => void;
}

export function ThemeTab({
	theme,
	themes,
	onThemeImportError,
	onThemeImportSuccess,
}: ThemeTabProps) {
	const t = useTranslate();
	const [showMoreThemes, setShowMoreThemes] = useState(false);
	const {
		activeThemeId,
		setActiveThemeId,
		customThemeColors,
		setCustomThemeColors,
		customThemeBaseId,
		setCustomThemeBaseId,
		themeGloss,
		setThemeGloss,
		themeFollowSystem,
		setThemeFollowSystem,
		lightThemeId,
		setLightThemeId,
		darkThemeId,
		setDarkThemeId,
	} = useSettings();

	const themePickerRef = useRef<HTMLDivElement>(null);
	const isLightTheme = theme.mode === 'light';

	// Narrowed rather than trusted. `GLOSS_LEVEL_META[level]` is a lookup, so an
	// undefined or unrecognized value throws and takes the ENTIRE Settings modal
	// down with it, not just this section. The store hydrates asynchronously and
	// a settings blob written by an older build has no `themeGloss` at all, so
	// undefined is a state that really occurs rather than a theoretical one.
	const glossLevel = asGlossLevel(themeGloss);

	// Auto-focus theme picker on mount so Tab cycles themes immediately.
	// `preventScroll` is required: this container is taller than the scroll port
	// (three theme groups plus the custom builder), so a focus scroll lands the
	// panel somewhere in its middle, past the theme grid the user came to see.
	useEffect(() => {
		const timer = setTimeout(() => themePickerRef.current?.focus({ preventScroll: true }), 50);
		return () => clearTimeout(timer);
	}, []);

	// While following the system, a pick fills the slot matching the theme's
	// own mode: a light theme becomes the light-appearance theme, a dark or vibe
	// theme (and Custom, which is dark) becomes the dark-appearance theme.
	const pickTheme = (id: ThemeId) => {
		if (!themeFollowSystem) {
			setActiveThemeId(id);
		} else if (themes[id]?.mode === 'light') {
			setLightThemeId(id);
		} else {
			setDarkThemeId(id);
		}
	};
	const isPicked = (id: string) =>
		themeFollowSystem ? id === lightThemeId || id === darkThemeId : id === activeThemeId;

	// Group themes by mode (exclude 'custom' theme - it's handled separately)
	const groupedThemes = Object.values(themes).reduce(
		(acc: Record<string, Theme[]>, t: Theme) => {
			if (t.id === 'custom') return acc; // Skip custom theme in regular grouping
			if (!acc[t.mode]) acc[t.mode] = [];
			acc[t.mode].push(t);
			return acc;
		},
		{} as Record<string, Theme[]>
	);

	const handleThemePickerKeyDown = (e: React.KeyboardEvent) => {
		if (e.key === 'Tab') {
			e.preventDefault();
			e.stopPropagation();
			// Create ordered array: dark themes first, then light, then vibe, then custom (cycling back to dark)
			const allThemes = [
				...(groupedThemes['dark'] || []),
				...(groupedThemes['light'] || []),
				...(groupedThemes['vibe'] || []),
			];
			// Add 'custom' as the last item in the cycle
			const allThemeIds = [...allThemes.map((t) => t.id), 'custom'];
			// While following the system, start from the theme on screen: the
			// slot the device's appearance picked, not activeThemeId.
			const currentId = themeFollowSystem ? theme.id : activeThemeId;
			let currentIndex = allThemeIds.findIndex((id: string) => id === currentId);
			if (currentIndex === -1) currentIndex = 0;

			let newThemeId: string;
			if (e.shiftKey) {
				// Shift+Tab: go backwards
				const prevIndex = currentIndex === 0 ? allThemeIds.length - 1 : currentIndex - 1;
				newThemeId = allThemeIds[prevIndex];
			} else {
				// Tab: go forward
				const nextIndex = (currentIndex + 1) % allThemeIds.length;
				newThemeId = allThemeIds[nextIndex];
			}
			pickTheme(newThemeId as ThemeId);

			// Scroll the newly selected theme button into view
			setTimeout(() => {
				const themeButton = themePickerRef.current?.querySelector(
					`[data-theme-id="${newThemeId}"]`
				);
				themeButton?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
			}, 0);
		}
	};

	return (
		<div className="space-y-5">
			<div data-setting-id="theme-neutral-appearance">
				<SettingsSectionHeading icon={SunMoon}>{t('Appearance')}</SettingsSectionHeading>
				<SectionCard theme={theme} className="space-y-3">
					<p className="text-xs opacity-70">
						{t(
							'The main interface uses neutral GitHub colors. Other themes stay available under More themes.'
						)}
					</p>
					<div className="grid grid-cols-2 gap-3">
						{(['github-light', 'github-dark'] as const).map((id) => {
							const themeOption = themes[id];
							if (!themeOption) return null;
							const picked = isPicked(id);
							return (
								<button
									key={id}
									data-testid={`appearance-${id}`}
									aria-pressed={picked}
									aria-label={t(id === 'github-light' ? 'Light' : 'Dark')}
									onClick={() => {
										setThemeFollowSystem(false);
										setActiveThemeId(id);
									}}
									className={`p-4 rounded-lg border text-left transition-colors ${picked ? 'ring-2' : ''}`}
									style={
										{
											backgroundColor: themeOption.colors.bgSidebar,
											borderColor: themeOption.colors.border,
											'--tw-ring-color': themeOption.colors.accent,
										} as React.CSSProperties
									}
								>
									<div className="flex items-center justify-between">
										<span style={{ color: themeOption.colors.textMain }}>
											{t(id === 'github-light' ? 'Light' : 'Dark')}
										</span>
										{picked && (
											<Check className="w-4 h-4" style={{ color: themeOption.colors.accent }} />
										)}
									</div>
									<div className="mt-3 flex h-2 overflow-hidden rounded">
										<div
											className="flex-1"
											style={{ backgroundColor: themeOption.colors.bgMain }}
										/>
										<div
											className="flex-1"
											style={{ backgroundColor: themeOption.colors.bgActivity }}
										/>
										<div
											className="flex-1"
											style={{ backgroundColor: themeOption.colors.accent }}
										/>
									</div>
								</button>
							);
						})}
					</div>
					<ToggleSettingRow
						theme={theme}
						title={t('Automatic')}
						description={t('Use your computer’s light or dark appearance.')}
						checked={themeFollowSystem}
						onChange={(enabled) => {
							if (enabled) {
								setLightThemeId('github-light');
								setDarkThemeId('github-dark');
							}
							setThemeFollowSystem(enabled);
						}}
						ariaLabel={t('Automatic')}
						clickableRow
					/>
				</SectionCard>
			</div>
			<div>
				<button
					type="button"
					aria-expanded={showMoreThemes}
					onClick={() => setShowMoreThemes((current) => !current)}
					className="text-sm underline underline-offset-4"
					style={{ color: theme.colors.textDim }}
				>
					{t('More themes')}
				</button>
			</div>
			{showMoreThemes && (
				<>
					{/* Surface Gloss. Sits above the picker because it applies to whichever
			    theme is chosen below, rather than being a property of one of them. */}
					<div data-setting-id="theme-surface-gloss">
						<SettingsSectionHeading icon={Lightbulb}>{t('Surface Gloss')}</SettingsSectionHeading>
						<p className="text-xs opacity-70 mb-2">
							Adds a light source to the sidebars, headers, tab bar and composer so panels read as
							stacked layers instead of one flat sheet. It only adds highlights and shadows, so no
							theme color changes and text stays exactly as legible as it is now.
						</p>
						<Slider
							theme={theme}
							label="Intensity"
							value={glossLevelIndex(glossLevel)}
							onChange={(index) => setThemeGloss(glossLevelAtIndex(index))}
							tickLabels={GLOSS_TICK_LABELS}
							disabled={isLightTheme}
						/>
						<p className="text-xs-plus opacity-55 mt-2">
							{isLightTheme
								? 'Gloss is off on light themes: a white highlight on a light surface is invisible at best and muddy at worst.'
								: GLOSS_LEVEL_META[glossLevel].description}
						</p>
					</div>

					<div data-setting-id="theme-follow-system">
						<SettingsSectionHeading icon={SunMoon}>
							{t('Follow System Appearance')}
						</SettingsSectionHeading>
						<SectionCard theme={theme}>
							<ToggleSettingRow
								theme={theme}
								title="Match the device's light or dark setting"
								description="Each window resolves this on its own device, so a phone on the web interface follows the phone and the desktop follows the computer."
								checked={themeFollowSystem}
								onChange={setThemeFollowSystem}
								ariaLabel={t('Follow system appearance')}
							/>
							{themeFollowSystem && (
								<p className="text-xs-plus opacity-55">
									Light: {themes[lightThemeId]?.name ?? lightThemeId}. Dark:{' '}
									{themes[darkThemeId]?.name ?? darkThemeId}. Pick a light theme below to set the
									light one, or a dark or vibe theme to set the dark one.
								</p>
							)}
						</SectionCard>
					</div>

					<div
						data-setting-id="theme-picker"
						ref={themePickerRef}
						className="space-y-5 outline-none"
						tabIndex={0}
						onKeyDown={handleThemePickerKeyDown}
						role="group"
						aria-label="Theme picker"
					>
						{['dark', 'light', 'vibe'].map((mode) => (
							<div key={mode}>
								<SettingsSectionHeading
									icon={mode === 'dark' ? Moon : mode === 'light' ? Sun : Sparkles}
								>
									{t(mode === 'dark' ? 'Dark Mode' : mode === 'light' ? 'Light Mode' : 'Vibe Mode')}
								</SettingsSectionHeading>
								<div className="grid grid-cols-2 gap-3">
									{groupedThemes[mode]?.map((themeItem: Theme) => (
										<button
											key={themeItem.id}
											data-theme-id={themeItem.id}
											onClick={() => pickTheme(themeItem.id)}
											className={`p-3 rounded-lg border text-left transition-all ${isPicked(themeItem.id) ? 'ring-2' : ''}`}
											style={
												{
													borderColor: theme.colors.border,
													backgroundColor: themeItem.colors.bgSidebar,
													'--tw-ring-color': themeItem.colors.accent,
												} as React.CSSProperties
											}
											tabIndex={-1}
										>
											<div className="flex justify-between items-center mb-2">
												<span
													className="text-sm font-bold"
													style={{ color: themeItem.colors.textMain }}
												>
													{t(themeItem.name)}
												</span>
												{isPicked(themeItem.id) && (
													<Check className="w-4 h-4" style={{ color: themeItem.colors.accent }} />
												)}
											</div>
											<div className="flex h-3 rounded overflow-hidden">
												<div
													className="flex-1"
													style={{ backgroundColor: themeItem.colors.bgMain }}
												/>
												<div
													className="flex-1"
													style={{ backgroundColor: themeItem.colors.bgActivity }}
												/>
												<div
													className="flex-1"
													style={{ backgroundColor: themeItem.colors.accent }}
												/>
											</div>
										</button>
									))}
								</div>
							</div>
						))}

						{/* Custom Theme Builder */}
						<div data-theme-id="custom">
							<CustomThemeBuilder
								theme={theme}
								customThemeColors={customThemeColors}
								setCustomThemeColors={setCustomThemeColors}
								customThemeBaseId={customThemeBaseId}
								setCustomThemeBaseId={setCustomThemeBaseId}
								isSelected={isPicked('custom')}
								onSelect={() => pickTheme('custom')}
								onImportError={onThemeImportError}
								onImportSuccess={onThemeImportSuccess}
							/>
						</div>
					</div>
				</>
			)}
		</div>
	);
}
