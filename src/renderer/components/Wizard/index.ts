/**
 * Wizard Module
 *
 * Onboarding wizard for new users to set up their first AI coding assistant session.
 * Guides users through agent selection, directory configuration, project discovery,
 * and document generation.
 */

export { CldexWizard } from './CldexWizard';
export { WizardProvider, useWizard } from './WizardContext';
export { WizardResumeModal } from './WizardResumeModal';
export { WizardExitConfirmModal } from './WizardExitConfirmModal';
export { ScreenReaderAnnouncement, useAnnouncement } from './ScreenReaderAnnouncement';
export type { WizardState, WizardStep, SerializableWizardState } from './WizardContext';
export type { AnnouncementPoliteness } from './ScreenReaderAnnouncement';
