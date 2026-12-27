import { Languages } from 'lucide-react';
import { lang, setLang } from './i18n';
/** Le nom de chaque langue reste écrit dans cette langue. */
export const LangSwitch = ({ className = '' }: { className?: string }) => <button type="button" className={`lang ${className}`} lang={lang === 'fr' ? 'ar' : 'fr'} translate="no" onClick={() => setLang(lang === 'fr' ? 'ar' : 'fr')}><Languages size={18} aria-hidden /><span>{lang === 'fr' ? 'العربية' : 'Français'}</span></button>;
