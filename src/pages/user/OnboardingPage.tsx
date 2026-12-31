import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Camera, Check, User } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { Gender } from '../../types/nearme';
import { useApp } from '../../contexts/AppContext';
import {
  completeOnboarding,
  ensureUserRecords,
  updateUserProfile,
  uploadProfilePhoto,
} from '../../services/profileService';
import { formatGoogleAuthError } from '../../utils/authErrors';
import { NearMeLogo } from '../../components/NearMeLogo';
import { LanguageSelector } from '../../components/LanguageSelector';

const inputClass =
  'w-full px-3.5 py-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-950 dark:text-white placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-[#FF305C] focus:border-transparent transition-shadow';

export const OnboardingPage: React.FC = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { firebaseUser, account, profile, language, refreshUserData } = useApp();
  const isFa = language === 'fa';

  const [displayName, setDisplayName] = useState(profile?.displayName || '');
  const [gender, setGender] = useState<Gender>(profile?.gender || 'other');
  const [country, setCountry] = useState(
    profile?.country && profile.country !== 'International' ? profile.country : ''
  );
  const [city, setCity] = useState(profile?.city && profile.city !== 'Global' ? profile.city : '');
  const [biography, setBiography] = useState(profile?.biography || '');
  const [mainPhotoPreview, setMainPhotoPreview] = useState(profile?.mainPhotoUrl || '');
  const [photoUploading, setPhotoUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (profile) {
      setDisplayName((prev) => prev || profile.displayName);
      setGender((prev) => (prev === 'other' && profile.gender ? profile.gender : prev));
      setCountry((prev) => prev || (profile.country === 'International' ? '' : profile.country));
      setCity((prev) => prev || (profile.city === 'Global' ? '' : profile.city));
      setBiography((prev) => prev || profile.biography || '');
      if (profile.mainPhotoUrl) setMainPhotoPreview(profile.mainPhotoUrl);
    }
  }, [profile]);

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !firebaseUser) return;
    setError('');
    setPhotoUploading(true);
    try {
      const uploaded = await uploadProfilePhoto({
        uid: firebaseUser.uid,
        file,
        visibility: 'public',
      });
      setMainPhotoPreview(uploaded.url);
      await refreshUserData();
    } catch (err) {
      setError(
        formatGoogleAuthError(err, language, t('errors.generic'), undefined, 'email').message
      );
    } finally {
      setPhotoUploading(false);
    }
  };

  const handleSkip = async () => {
    if (!firebaseUser) return;
    setError('');
    setSaving(true);
    try {
      if (!account) {
        await ensureUserRecords({
          uid: firebaseUser.uid,
          displayName: displayName.trim() || firebaseUser.displayName,
          email: firebaseUser.email,
          emailVerified: firebaseUser.emailVerified,
          language,
        });
      }
      await completeOnboarding(firebaseUser.uid);
      await refreshUserData();
      navigate('/nearby', { replace: true });
    } catch (err) {
      setError(
        formatGoogleAuthError(err, language, t('errors.generic'), undefined, 'email').message
      );
    } finally {
      setSaving(false);
    }
  };

  const handleSaveAndEnter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) return;
    setError('');

    const cleanName = displayName.trim();
    if (cleanName && cleanName.length < 2) {
      setError(
        isFa
          ? 'نام نمایشی باید حداقل ۲ کاراکتر باشد.'
          : 'Display name must be at least 2 characters.'
      );
      return;
    }

    setSaving(true);
    try {
      if (!account || !profile) {
        await ensureUserRecords({
          uid: firebaseUser.uid,
          displayName: cleanName || firebaseUser.displayName,
          email: firebaseUser.email,
          emailVerified: firebaseUser.emailVerified,
          language,
        });
      }

      const patch: Partial<{
        displayName: string;
        gender: Gender;
        country: string;
        city: string;
        biography: string;
      }> = {
        gender,
        biography: biography.trim(),
      };
      if (cleanName.length >= 2) patch.displayName = cleanName;
      if (country.trim()) patch.country = country.trim();
      if (city.trim()) patch.city = city.trim();

      await updateUserProfile(firebaseUser.uid, patch);
      await completeOnboarding(firebaseUser.uid);
      await refreshUserData();
      navigate('/nearby', { replace: true });
    } catch (err) {
      setError(
        formatGoogleAuthError(err, language, t('errors.generic'), undefined, 'email').message
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-white dark:bg-black text-zinc-950 dark:text-white flex flex-col">
      <header className="h-16 px-4 sm:px-6 max-w-4xl w-full mx-auto flex items-center justify-between gap-4">
        <NearMeLogo size={28} />
        <LanguageSelector compact />
      </header>

      <main className="flex-1 flex items-center justify-center px-4 py-6 sm:p-6">
        <form
          onSubmit={handleSaveAndEnter}
          className="max-w-lg w-full rounded-3xl bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 p-6 sm:p-8 space-y-6"
        >
          <div className="text-center space-y-1">
            <h1 className="font-display text-2xl font-extrabold tracking-tight">
              {isFa ? 'تکمیل سریع پروفایل' : 'Quick profile setup'}
            </h1>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              {isFa
                ? 'اختیاری است؛ همین الان می‌توانید رد شوید و بعداً کامل کنید.'
                : 'Optional — you can skip now and finish anytime later.'}
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-600 dark:text-rose-400"
            >
              {error}
            </div>
          )}

          {/* Circular Avatar Upload */}
          <div className="flex flex-col items-center gap-2.5">
            <label className="relative cursor-pointer group">
              <div className="nm-story-ring p-[3px] rounded-full w-24 h-24">
                <div className="w-full h-full rounded-full bg-white dark:bg-black p-[2px]">
                  <div className="w-full h-full rounded-full bg-zinc-100 dark:bg-zinc-900 overflow-hidden flex items-center justify-center">
                    {mainPhotoPreview ? (
                      <img
                        src={mainPhotoPreview}
                        alt="Profile"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <User className="w-9 h-9 text-zinc-400" />
                    )}
                  </div>
                </div>
              </div>
              <span className="absolute bottom-0 end-0 w-8 h-8 rounded-full bg-[#FF305C] text-white border-2 border-white dark:border-zinc-950 flex items-center justify-center shadow-sm group-hover:scale-105 transition-transform">
                <Camera className="w-4 h-4" />
              </span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="sr-only"
                onChange={handlePhotoUpload}
                disabled={photoUploading || saving}
              />
            </label>
            <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
              {photoUploading
                ? t('common.loading')
                : isFa
                  ? 'افزودن عکس پروفایل (اختیاری)'
                  : 'Add a profile photo (optional)'}
            </span>
          </div>

          <div className="space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1.5 text-zinc-600 dark:text-zinc-400">
                  {t('auth.displayName')}
                </label>
                <input
                  type="text"
                  maxLength={60}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className={inputClass}
                />
              </div>

              <div>
                <label className="block text-xs font-medium mb-1.5 text-zinc-600 dark:text-zinc-400">
                  {t('common.gender')}
                </label>
                <select
                  value={gender}
                  onChange={(e) => setGender(e.target.value as Gender)}
                  className={inputClass}
                >
                  <option value="woman">{t('common.genders.woman')}</option>
                  <option value="man">{t('common.genders.man')}</option>
                  <option value="nonbinary">{t('common.genders.nonbinary')}</option>
                  <option value="other">{t('common.genders.other')}</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium mb-1.5 text-zinc-600 dark:text-zinc-400">
                  {t('common.country')}
                </label>
                <input
                  type="text"
                  maxLength={80}
                  value={country}
                  onChange={(e) => setCountry(e.target.value)}
                  className={inputClass}
                />
              </div>

              <div>
                <label className="block text-xs font-medium mb-1.5 text-zinc-600 dark:text-zinc-400">
                  {t('common.city')}
                </label>
                <input
                  type="text"
                  maxLength={80}
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className={inputClass}
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium mb-1.5 text-zinc-600 dark:text-zinc-400">
                {t('common.biography')}
              </label>
              <textarea
                rows={2}
                maxLength={600}
                value={biography}
                onChange={(e) => setBiography(e.target.value)}
                className={inputClass}
              />
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
            <button
              type="button"
              disabled={saving || photoUploading}
              onClick={handleSkip}
              className="flex-1 py-3 px-4 rounded-xl bg-zinc-100 dark:bg-zinc-900 hover:bg-zinc-200 dark:hover:bg-zinc-800 text-zinc-900 dark:text-white text-sm font-semibold transition-colors disabled:opacity-50"
            >
              {isFa ? 'رد کردن و ورود' : 'Skip for now'}
            </button>
            <button
              type="submit"
              disabled={saving || photoUploading}
              className="flex-1 py-3 px-4 rounded-xl bg-[#FF305C] hover:bg-[#e11d48] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
            >
              {saving ? (
                <span>{t('common.loading')}</span>
              ) : (
                <>
                  <Check className="w-4 h-4" />
                  <span>{isFa ? 'ذخیره و شروع' : 'Save & Start'}</span>
                  <ArrowRight className="w-4 h-4 rtl:rotate-180" />
                </>
              )}
            </button>
          </div>
        </form>
      </main>
    </div>
  );
};
