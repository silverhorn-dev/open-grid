// ================= MEDIA & COMPRESSION =================
// Kantenlaenge der grossen Profilbild-Fassung (Bildbetrachter), das Profil selbst traegt nur 200 px.
const AVATAR_FULL_EDGE = 1280;

// ----- Zwei Profile: "Entdecken" und "Chat & Freunde" -----
// Es gibt immer zwei Profile (nutzer 2026-11-01: kein Schalter mehr). Das Hauptprofil (`myProfile`) ist
// das fuer Entdecken, `myProfile.social` das fuer "Chat & Freunde" (eigene Felder, Profilbild, Galerie).
// Beim Einrichten (und fuer bestehende Profile beim ersten Laden) wird das vorhandene Profil in beide
// geschrieben; danach pflegt man sie getrennt. Peers in "Chat & Freunde" bekommen das Social-Profil
// (matching.js buildProfilePayloadFor), alle anderen das Entdecken-Profil.
function socialProfileEnabled() {
    return Boolean(state.myProfile?.social?.fields);
}

// Legt das Social-Profil als Kopie des Hauptprofils an, wenn es noch keins gibt (bzw. es frueher per
// Schalter aus war: dann galt ein Profil fuer alles, die Kopie gibt genau diesen Stand wieder).
// true = neu angelegt (muss gespeichert werden).
function ensureSocialProfile() {
    const social = state.myProfile?.social;
    if (social?.fields && social.enabled !== false) return false;
    state.myProfile.social = {
        fields: JSON.parse(JSON.stringify(state.myProfile.fields || {})),
        avatar: state.myProfile.avatar || null,
        avatarFull: state.myProfile.avatarFull ? { ...state.myProfile.avatarFull } : null,
        gallery: (state.myProfile.gallery || []).map(item => ({ ...item }))
    };
    return true;
}

// Teil des eigenen Profils fuer einen Bereich ('discovery' | 'social'): { fields, avatar, avatarFull, gallery }.
function profilePart(area) {
    return area === 'social' && socialProfileEnabled() ? state.myProfile.social : state.myProfile;
}

function currentModeArea() {
    return typeof isSocialMode === 'function' && isSocialMode() ? 'social' : 'discovery';
}

// Bereich, der im Profil-Editor gerade bearbeitet wird (Auswahl, wenn beide Bereiche an sind).
function editingProfileArea() {
    if (!socialProfileEnabled() || !bothProfileAreas()) return currentModeArea();
    return state.profileEditArea === 'social' || state.profileEditArea === 'discovery' ? state.profileEditArea : currentModeArea();
}

function bothProfileAreas() {
    return typeof scopeIncludes !== 'function' || (scopeIncludes('social') && scopeIncludes('discovery'));
}

function editingProfilePart() {
    return profilePart(editingProfileArea());
}

// Felder des bearbeiteten Bereichs: das Schema des aktiven Modus, sonst das des anderen Bereichs.
function editingProfileSchema() {
    const area = editingProfileArea();
    if (area === currentModeArea()) return PROFILE_SCHEMA;
    const schemas = typeof PROFILE_SCHEMAS === 'object' && PROFILE_SCHEMAS ? PROFILE_SCHEMAS : {};
    return (area === 'social' ? schemas.friends || schemas.chat : schemas.discovery) || PROFILE_SCHEMA;
}

// Medien-Ids, die das andere Profil noch nutzt (die Kopie beim Anlegen teilt Bilder).
function profileMediaInUse(mediaId, exceptPart) {
    return [state.myProfile, state.myProfile.social].filter(part => part && part !== exceptPart)
        .some(part => part.avatarFull?.id === mediaId || (part.gallery || []).some(item => item.id === mediaId));
}

function setProfileEditArea(area) {
    if (!socialProfileEnabled() || !bothProfileAreas() || !['discovery', 'social'].includes(area)) return;
    if (state.profileDirty && !window.confirm(t('profile.discardUnsavedChanges'))) {
        renderSocialProfileControls();
        return;
    }
    if (state.profileDirty) discardProfileChanges();
    state.profileEditArea = area;
    renderSocialProfileControls();
    renderProfileForm();
}

// Auswahl "Entdecken | Chat & Freunde" im Profil, nur wenn beide Bereiche an sind.
function renderSocialProfileControls() {
    const card = document.getElementById('social-profile-controls');
    if (!card) return;
    card.classList.toggle('hidden', !bothProfileAreas() || !socialProfileEnabled());
    const chooser = document.getElementById('profile-area-chooser');
    chooser?.classList.remove('hidden');
    const area = editingProfileArea();
    chooser?.querySelectorAll('[data-profile-area]').forEach(button => {
        const active = button.dataset.profileArea === area;
        button.classList.toggle('is-active', active);
        button.setAttribute('aria-pressed', String(active));
    });
}
function compressImage(file, maxWidth, maxHeight, quality = 0.8) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.readAsDataURL(file);
        reader.onload = (e) => {
            const img = new Image();
            img.src = e.target.result;
            img.onload = () => {
                let { width, height } = img;
                if (width > height) { if (width > maxWidth) { height = Math.round((height *= maxWidth / width)); width = maxWidth; } }
                else { if (height > maxHeight) { width = Math.round((width *= maxHeight / height)); height = maxHeight; } }
                const canvas = document.createElement('canvas');
                canvas.width = width; canvas.height = height;
                canvas.getContext('2d').drawImage(img, 0, 0, width, height);
                resolve(canvas.toDataURL('image/jpeg', quality));
            };
        };
    });
}

async function handleAvatarUpload(input) {
    if (!input.files?.[0]) return;
    try {
        // Starke Komprimierung, da der Server in app.js bei 50.000 Zeichen abschneidet
        const base64 = await compressImage(input.files[0], 200, 200, 0.6);
        // Grosse Fassung fuer den Bildbetrachter: liegt nur lokal, andere holen sie wie Galeriebilder per
        // P2P (IMAGE_REQUEST), sofern sie das Profilbild sehen duerfen. Im Profil steht nur der Verweis.
        const full = await compressImage(input.files[0], AVATAR_FULL_EDGE, AVATAR_FULL_EDGE, 0.82);
        const part = editingProfilePart();
        const previousFull = part.avatarFull?.id;
        const fullId = `avatar_${window.crypto.randomUUID()}`;
        await cacheMedia(fullId, full, 1);
        part.avatarFull = { id: fullId, version: 1, sha256: await sha256Base64(full) };
        // Der Haken gilt nur fuer das gepruefte Bild (verify.js).
        if (part === state.myProfile) delete state.myProfile.verification;
        if (previousFull && !profileMediaInUse(previousFull, part)) deleteDatabaseRecord('media', previousFull).catch(() => {});
        part.avatar = base64;
        document.getElementById('edit-avatar-preview').src = base64;
        await saveUserProfile();
        showToast(t('profile.pictureUpdated'), 'success');
        if (typeof renderVerifyCard === 'function') renderVerifyCard();
    } catch (e) { showToast(t('profile.pictureUploadFailed'), 'error'); }
}

async function handleGalleryUpload(input) {
    if (!input.files?.[0]) return;
    const part = editingProfilePart();
    if (!part.gallery) part.gallery = [];
    try {
        const base64 = await compressImage(input.files[0], 800, 800, 0.75);
        const imgId = 'img_' + window.crypto.randomUUID();
        await cacheMedia(imgId, base64, 1);
        part.gallery.push({ id: imgId, version: 1, sha256: await sha256Base64(base64) });
        renderEditGallery();
        await saveUserProfile();
        showToast(t('profile.imageAddedToGallery'), 'success');
    } catch (e) { showToast(t('profile.uploadFailed'), 'error'); }
    input.value = '';
}

function removeGalleryImage(id) {
    const part = editingProfilePart();
    part.gallery = (part.gallery || []).filter(g => g.id !== id);
    if (!profileMediaInUse(id, part)) deleteDatabaseRecord('media', id);
    renderEditGallery();
    saveUserProfile();
}

async function renderEditGallery() {
    const part = editingProfilePart();
    if (!part.gallery) part.gallery = [];
    const container = document.getElementById('edit-gallery-container');
    if (!container) return;

    // DOM statt HTML-Strings: keine Inline-Handler (strikte CSP) und kein innerHTML mit Daten.
    const tiles = await Promise.all(part.gallery.map(async meta => {
        const media = await loadMedia(meta.id);
        if (!media || !isSafeInlineImage(media.data)) return null;
        const tile = document.createElement('div');
        tile.className = 'w-20 h-20 rounded-xl overflow-hidden relative group border border-slate-800 shrink-0';
        const image = document.createElement('img');
        image.src = media.data;
        image.alt = '';
        image.className = 'w-full h-full object-cover';
        const remove = document.createElement('button');
        remove.type = 'button';
        remove.className = 'absolute top-1 right-1 w-6 h-6 bg-red-600 hover:bg-red-500 text-white rounded-full opacity-0 group-hover:opacity-100 transition shadow-lg flex items-center justify-center text-xs';
        remove.setAttribute('aria-label', t('common.removeImage'));
        remove.innerHTML = '<i class="fa-solid fa-xmark"></i>';
        remove.onclick = () => removeGalleryImage(meta.id);
        tile.append(image, remove);
        return tile;
    }));

    const addButton = document.createElement('label');
    addButton.id = 'add-gallery-btn';
    addButton.className = 'w-20 h-20 rounded-xl bg-slate-950 border border-dashed border-slate-700 flex flex-col items-center justify-center cursor-pointer hover:border-brand-500 hover:text-brand-400 text-slate-500 transition shrink-0';
    addButton.innerHTML = '<i class="fa-solid fa-plus text-xl"></i>';
    const fileInput = document.createElement('input');
    fileInput.type = 'file';
    fileInput.accept = 'image/*';
    fileInput.className = 'hidden';
    fileInput.onchange = () => handleGalleryUpload(fileInput);
    addButton.appendChild(fileInput);

    container.replaceChildren(...tiles.filter(Boolean), addButton);
}

// ================= DYNAMIC FORM =================
// ----- Ungespeicherte Aenderungen -----
// Felder schreiben bei "change" in state.myProfile.fields; gespeichert (verteilt) wird erst mit
// "Speichern". Solange etwas abweicht, steht unten eine Leiste mit Verwerfen/Speichern.
// Stand fuer "ungespeichert": Felder plus Sichtbarkeit je Feld (Board T42 P4).
function profileEditState() {
    return JSON.stringify({ fields: editingProfilePart().fields || {}, fieldVisibility: state.myProfile.fieldVisibility || {}, privateFields: state.myProfile.privateFields || [] });
}

function snapshotProfileFields() {
    state.profileSnapshot = profileEditState();
    setProfileDirty(false);
}

function setProfileDirty(dirty) {
    state.profileDirty = dirty;
    document.getElementById('profile-save-bar')?.classList.toggle('hidden', !dirty);
}

function refreshProfileDirty() {
    setProfileDirty(state.profileSnapshot !== null && profileEditState() !== state.profileSnapshot);
}

function discardProfileChanges() {
    if (state.profileSnapshot) {
        const snapshot = JSON.parse(state.profileSnapshot);
        editingProfilePart().fields = snapshot.fields;
        state.myProfile.fieldVisibility = snapshot.fieldVisibility;
        state.myProfile.privateFields = snapshot.privateFields;
    }
    setProfileDirty(false);
    renderProfileForm();
}

function renderProfileForm(containerId = 'dynamic-profile-form') {
    const container = document.getElementById(containerId);
    if (!container) return;
    container.innerHTML = '';

    const schemaInput = document.getElementById('schema-json-input');
    if (schemaInput) schemaInput.value = JSON.stringify(PROFILE_SCHEMA, null, 2);
    // Profil-Editor: der gewaehlte Bereich (eigenes Social-Profil); Onboarding: immer das Hauptprofil.
    const editor = containerId === 'dynamic-profile-form';
    const part = editor ? editingProfilePart() : state.myProfile;
    if (!part.fields) part.fields = {};
    if (editor && typeof renderVerifyCard === 'function') renderVerifyCard();
    const schema = editor ? editingProfileSchema() : PROFILE_SCHEMA;

    if (editor) {
        renderSocialProfileControls();
        document.getElementById('edit-avatar-preview').src = localAvatar(part.avatar);
        renderEditGallery();
        // Neu zeichnen (z. B. Moduswechsel) behaelt ungespeicherte Aenderungen und ihre Leiste.
        if (!state.profileDirty) snapshotProfileFields();
        container.oninput = () => setProfileDirty(true);
        container.onchange = () => refreshProfileDirty();
    }

    const inputClass = 'w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-base md:text-sm text-slate-100 focus:outline-hidden focus:border-brand-500';
    // Bedingte Felder (Board T42 P5): aendert sich ein Feld, von dem andere abhaengen, neu zeichnen.
    const parents = new Set(schema.map(field => field.showIf?.field).filter(Boolean));
    const afterChange = key => {
        if (parents.has(key)) renderProfileForm(containerId);
    };
    // Ein Listener je Container (wird bei jedem Zeichnen ersetzt, nicht gestapelt).
    if (container.profileChangeHandler) container.removeEventListener('change', container.profileChangeHandler);
    container.profileChangeHandler = event => {
        const key = event.target.closest?.('[data-profile-key]')?.dataset.profileKey;
        if (key) afterChange(key);
    };
    container.addEventListener('change', container.profileChangeHandler);
    schema.forEach(field => {
        if (!fieldConditionMet(field, part.fields, schema)) return;
        // Abschnitt-Ueberschrift (Schema-Option `section`) ueber die ganze Breite.
        if (field.section) {
            const heading = document.createElement('h4');
            heading.className = 'profile-section-title md:col-span-2';
            heading.textContent = localizedText(field.section);
            container.appendChild(heading);
        }
        const wrapper = document.createElement('div');
        wrapper.dataset.profileKey = field.key;
        // Freitextfelder ("Ueber mich") nehmen die ganze Breite ein.
        wrapper.className = field.type === 'description' ? 'space-y-1 md:col-span-2' : 'space-y-1';

        const label = document.createElement('label');
        label.className = 'text-xs font-bold text-slate-400';
        label.textContent = localizedText(field.label) + (field.required ? ' *' : '');
        wrapper.appendChild(label);
        // Sichtbarkeit je Feld (Board T42 P4): nie lockerer als der Standard des Schemas.
        if (containerId === 'dynamic-profile-form' && field.key !== 'displayName' && getMyVisibility() !== 3) {
            wrapper.appendChild(fieldVisibilityControl(field));
        }

        // Hinweis unter dem Feld (Schema-Option `hint`).
        const appendHint = () => {
            if (!field.hint) return;
            const hint = document.createElement('p');
            hint.className = 'profile-field-hint';
            hint.textContent = localizedText(field.hint);
            wrapper.appendChild(hint);
        };
        const currentValue = part.fields[field.key] ?? localizedText(field.default) ?? '';
        if (part.fields[field.key] === undefined && field.default !== undefined) {
            part.fields[field.key] = currentValue;
        }
        let input;

        if (field.type === 'multiselect') {
            // Mehrfachauswahl als Chips (eine native Liste mit Mehrfachauswahl ist auf dem Handy muehsam).
            const chips = document.createElement('div');
            chips.className = 'grid-filter-chips profile-chips';
            chips.dataset.profileField = field.key;
            const selected = new Set(Array.isArray(currentValue) ? currentValue : []);
            field.options.forEach(optionValue => {
                const chip = document.createElement('button');
                chip.type = 'button';
                chip.className = `grid-filter-chip${selected.has(optionValue) ? ' is-active' : ''}`;
                chip.textContent = optionLabel(field, optionValue);
                chip.setAttribute('aria-pressed', String(selected.has(optionValue)));
                chip.onclick = () => {
                    if (selected.has(optionValue)) selected.delete(optionValue);
                    else selected.add(optionValue);
                    chip.classList.toggle('is-active', selected.has(optionValue));
                    chip.setAttribute('aria-pressed', String(selected.has(optionValue)));
                    part.fields[field.key] = field.options.filter(value => selected.has(value));
                    afterChange(field.key);
                };
                chips.appendChild(chip);
            });
            wrapper.appendChild(chips);
            appendHint();
            container.appendChild(wrapper);
            return;
        }
        if (field.type === 'boolean') {
            // Ja/Nein als Schalter; ohne Pflicht bleibt "keine Angabe" moeglich (Auswahl statt Schalter).
            const choice = document.createElement('select');
            choice.className = inputClass;
            choice.dataset.profileField = field.key;
            const entries = [...(field.required ? [] : [['', '–']]), ['true', t('profile.yes')], ['false', t('profile.no')]];
            for (const [value, text] of entries) {
                const option = document.createElement('option');
                option.value = value;
                option.textContent = text;
                option.selected = String(currentValue) === value;
                choice.appendChild(option);
            }
            choice.onchange = () => {
                if (choice.value === '') delete part.fields[field.key];
                else part.fields[field.key] = choice.value === 'true';
            };
            wrapper.appendChild(choice);
            appendHint();
            container.appendChild(wrapper);
            return;
        }
        if (field.type === 'range') {
            // Von-bis als zwei Zahlen, gespeichert als "von-bis".
            const range = parseRangeValue(currentValue) || {};
            const box = document.createElement('div');
            box.className = 'profile-range';
            box.dataset.profileField = field.key;
            const bound = (value, key) => {
                const input = document.createElement('input');
                Object.assign(input, { type: 'number', inputMode: 'numeric', className: inputClass, placeholder: key === 'min' ? t('grid.filterFrom') : t('grid.filterTo') });
                input.setAttribute('aria-label', `${localizedText(field.label)} ${input.placeholder}`);
                if (Number.isFinite(field.min)) input.min = field.min;
                if (Number.isFinite(field.max)) input.max = field.max;
                if (Number.isFinite(value)) input.value = value;
                input.dataset.bound = key;
                return input;
            };
            const from = bound(range.min, 'min');
            const to = bound(range.max, 'max');
            const update = () => {
                const read = input => (input.value === '' ? null : clampProfileNumber(field, Number(input.value)));
                const text = formatRangeValue(read(from), read(to));
                if (text) part.fields[field.key] = text;
                else delete part.fields[field.key];
            };
            from.onchange = update;
            to.onchange = update;
            box.append(from, document.createTextNode('–'), to);
            wrapper.appendChild(box);
            appendHint();
            container.appendChild(wrapper);
            return;
        }
        if (field.type === 'select') {
            input = document.createElement('select');
            // Ohne Pflicht und ohne Standard: leerer Eintrag, sonst stuende still die erste Option da.
            if (!field.required) {
                const empty = document.createElement('option');
                empty.value = '';
                empty.textContent = '–';
                empty.selected = !currentValue;
                input.appendChild(empty);
            }
            field.options.forEach((optionValue) => {
                const option = document.createElement('option');
                option.value = optionValue;
                option.textContent = optionLabel(field, optionValue);
                option.selected = Array.isArray(currentValue)
                    ? currentValue.includes(optionValue)
                    : currentValue === optionValue;
                input.appendChild(option);
            });
        } else if (field.type === 'description') {
            input = document.createElement('textarea');
            input.rows = 6;
            input.value = currentValue;
            // Waechst mit dem Text mit, damit nichts in einem Mini-Feld scrollt.
            const fitHeight = () => {
                input.style.height = 'auto';
                input.style.height = `${Math.max(input.scrollHeight, 144)}px`;
            };
            input.addEventListener('input', fitHeight);
            requestAnimationFrame(fitHeight);
        } else if (field.type === 'date') {
            // Geburtsdatum o. ae.: bleibt auf dem Geraet, andere sehen nur das Alter.
            input = document.createElement('input');
            input.type = 'date';
            input.value = typeof currentValue === 'string' ? currentValue : '';
            // min/max im Schema = Altersgrenzen in Jahren (z. B. min 18).
            const yearsAgo = years => {
                const date = new Date();
                date.setFullYear(date.getFullYear() - years);
                return date.toISOString().slice(0, 10);
            };
            input.max = yearsAgo(Number.isFinite(field.min) ? field.min : 0);
            if (Number.isFinite(field.max)) input.min = yearsAgo(field.max + 1);
        } else {
            input = document.createElement('input');
            input.type = ['number', 'measure'].includes(field.type) ? 'number' : 'text';
            input.value = Array.isArray(currentValue) ? currentValue.join(', ') : currentValue;
            if (field.min !== undefined) input.min = field.min;
            if (field.max !== undefined) input.max = field.max;
            if (field.type === 'measure') input.step = 'any';
        }
        if (field.placeholder && 'placeholder' in input) input.placeholder = localizedText(field.placeholder);
        if (Number.isInteger(field.maxLength) && 'maxLength' in input && input.type !== 'number') input.maxLength = field.maxLength;

        input.className = inputClass;
        if (field.type === 'description') input.classList.add('min-h-36', 'resize-y', 'leading-relaxed');

        input.onchange = (e) => {
            if (field.type === 'multiselect') {
                part.fields[field.key] = Array.from(e.target.selectedOptions, option => option.value);
            } else if (['number', 'measure'].includes(field.type)) {
                part.fields[field.key] = e.target.value === '' ? '' : clampProfileNumber(field, Number(e.target.value));
                if (part.fields[field.key] !== '') e.target.value = part.fields[field.key];
            } else if (field.type === 'date') {
                const age = ageFromDate(e.target.value);
                const outside = e.target.value && (age === null || (Number.isFinite(field.min) && age < field.min) || (Number.isFinite(field.max) && age > field.max));
                if (outside) {
                    showToast(t('profile.dateOutOfRange', { label: localizedText(field.label) }), 'error');
                    e.target.value = typeof part.fields[field.key] === 'string' ? part.fields[field.key] : '';
                    return;
                }
                if (e.target.value) part.fields[field.key] = e.target.value;
                else delete part.fields[field.key];
            } else if (field.type === 'tag') {
                part.fields[field.key] = e.target.value.split(',').map(value => value.trim()).filter(Boolean);
            } else {
                part.fields[field.key] = e.target.value;
            }
        };
        wrapper.appendChild(input);
        appendHint();
        container.appendChild(wrapper);
    });
}

const FIELD_VISIBILITY_LABELS = { all: () => t('profile.visibleAll'), matches: () => t('profile.visibleMatches'), friends: () => t('profile.visibleFriends') };

function fieldVisibilityControl(field) {
    const minimum = fieldVisibilityRank(field.visibility);
    const allowed = FIELD_VISIBILITY_LEVELS.slice(minimum);
    const current = fieldVisibilityOf(field);
    if (allowed.length === 1) {
        const fixed = document.createElement('span');
        fixed.className = 'profile-field-visibility';
        fixed.innerHTML = '<i class="fa-solid fa-lock"></i>';
        fixed.append(` ${FIELD_VISIBILITY_LABELS[current]()}`);
        return fixed;
    }
    const select = document.createElement('select');
    select.className = 'profile-field-visibility';
    select.dataset.fieldVisibility = field.key;
    select.setAttribute('aria-label', t('profile.fieldVisibility', { label: localizedText(field.label) }));
    for (const level of allowed) {
        const option = document.createElement('option');
        option.value = level;
        option.textContent = FIELD_VISIBILITY_LABELS[level]();
        option.selected = level === current;
        select.appendChild(option);
    }
    select.onchange = () => setFieldVisibility(field.key, select.value);
    return select;
}

// Zahl in die Grenzen des Schemas (min/max) legen.
function clampProfileNumber(field, number) {
    if (!Number.isFinite(number)) return '';
    let value = number;
    if (Number.isFinite(field.min)) value = Math.max(field.min, value);
    if (Number.isFinite(field.max)) value = Math.min(field.max, value);
    return value;
}

let resolveProfileOnboarding = null;

function openProfileOnboarding() {
    renderProfileForm('onboarding-profile-form');
    renderOnboardingModeChooser();
    document.getElementById('profile-onboarding-modal').classList.remove('hidden');
    return new Promise(resolve => {
        resolveProfileOnboarding = resolve;
    });
}

async function completeProfileOnboarding() {
    const errorOutput = document.getElementById('onboarding-profile-error');
    const button = document.getElementById('complete-onboarding-btn');
    const missingField = firstMissingRequired(PROFILE_SCHEMA, state.myProfile.fields);
    if (missingField) {
        errorOutput.textContent = t('profile.pleaseFillInRequiredField', { label: localizedText(missingField.label) });
        errorOutput.classList.remove('hidden');
        return;
    }
    // Eingefuegte Einladung (install-guide.js): nach dem Start annehmen wie ein geoeffneter Link.
    const inviteFragment = typeof onboardingInviteFragment === 'function'
        ? onboardingInviteFragment(document.getElementById('onboarding-invite-input')?.value)
        : '';
    if (inviteFragment === null) {
        errorOutput.textContent = t('modes.inviteLinkIsInvalid');
        errorOutput.classList.remove('hidden');
        return;
    }
    if (inviteFragment) state.pendingInvite = inviteFragment;

    button.disabled = true;
    errorOutput.classList.add('hidden');
    state.myProfile.version = 1;
    state.myProfile.updatedAt = Date.now();
    // Beim Einrichten gehen die Angaben in beide Profile (Entdecken und Chat & Freunde).
    state.myProfile.social = null;
    ensureSocialProfile();
    const persisted = await cacheOwnProfile();
    if (!persisted) {
        errorOutput.textContent = t('profile.couldNotBeStored');
        errorOutput.classList.remove('hidden');
        button.disabled = false;
        return;
    }

    await pinModeScope().catch(logBackgroundError('completeProfileOnboarding'));
    document.getElementById('profile-onboarding-modal').classList.add('hidden');
    renderProfileForm();
    const resolve = resolveProfileOnboarding;
    resolveProfileOnboarding = null;
    resolve?.();
}

function updateProfileSchemaFromJSON() {
    try {
        const schemaInput = document.getElementById('schema-json-input');
        PROFILE_SCHEMA = validateProfileSchema(JSON.parse(schemaInput.value));
        renderProfileForm();
        showToast(t('profile.schemaApplied'), 'success');
        logDebug('Dynamic profile schema updated.');
    } catch (error) {
        showToast(t('profile.invalidProfileSchema', { message: error.message }), 'error');
    }
}

// quiet: ohne Meldung (z. B. wenn sich nur ein unsichtbares Profil-Flag aendert).
// Speichern-Knopf im Profil-Editor: erst Pflichtfelder (Schema-Option `required`) pruefen. Andere Wege
// (Profilbild, Galerie, Status) speichern weiter ohne diese Pruefung.
async function saveProfileFromEditor() {
    const missing = firstMissingRequired(editingProfileSchema(), editingProfilePart().fields);
    if (missing) {
        showToast(t('profile.pleaseFillInRequiredField', { label: localizedText(missing.label) }), 'error');
        return false;
    }
    return saveUserProfile();
}

async function saveUserProfile({ quiet = false } = {}) {
    state.myProfile.version = (state.myProfile.version || 0) + 1;
    state.myProfile.updatedAt = Date.now();
    const persisted = await cacheOwnProfile();
    await registerWithWorkerGrid();
    if (quiet) {
        snapshotProfileFields();
        return;
    }
    showToast(
        persisted
            ? t('profile.savedAndShared')
            : t('profile.sharedForThisSession'),
        persisted ? 'success' : 'warning'
    );
    snapshotProfileFields();
}
