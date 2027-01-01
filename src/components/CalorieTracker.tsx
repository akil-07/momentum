import { useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { addMeal, dateKey, dayCalories, getState, latestWeight, liveMeals, liveSavedFoods, removeMeal, removeSavedFood, saveFoodLabel, setSettings, setSteps, toast, useStore } from '../store'
import { getSyncCfg, isFirebaseUrl } from '../sync'
import { analyzeFoodPhoto, analyzeFoodPhotos, analyzeFoodText, compressFoodImage, makeMealThumb, type DetectedFood } from '../foodVision'
import { searchFoodDb } from '../foodDb'
import { Btn, Chips, Field, IconBtn, Sheet, spring } from './common'
import { Icon } from './fx'
import { Shape, WavyBar } from './shapes'

const MULT_OPTIONS = [0.5, 1, 1.5, 2]

export function CalorieTracker() {
  const k = dateKey()
  const d = useStore(s => s.days[k])
  const target = useStore(s => s.settings.calorieTarget || 2000)
  const stepsTarget = useStore(s => s.settings.stepsTarget || 10000)
  const visionProvider = useStore(s => s.settings.visionProvider || 'gemini')
  const visionKey = useStore(s => s.settings.visionKey || '')
  const savedFoodsMap = useStore(s => s.savedFoods)
  const savedFoods = liveSavedFoods({ savedFoods: savedFoodsMap } as Parameters<typeof liveSavedFoods>[0])

  const steps = d?.steps || 0
  const activeKcal = d?.activeKcal || 0

  const [watchOpen, setWatchOpen] = useState(false)
  const [editingSteps, setEditingSteps] = useState(false)
  const [stepsInput, setStepsInput] = useState('')
  const [adding, setAdding] = useState(false)
  const [editingTarget, setEditingTarget] = useState(false)
  const [showList, setShowList] = useState(false)

  // Manual entry state
  const [name, setName] = useState('')
  const [kcal, setKcal] = useState('')
  const [protein, setProtein] = useState('')
  const [carbs, setCarbs] = useState('')
  const [fat, setFat] = useState('')
  const [targetInput, setTargetInput] = useState(String(target))

  // Snap photo scanner state
  const fileRef = useRef<HTMLInputElement>(null)
  const cameraRef = useRef<HTMLInputElement>(null)
  const snapAppendRef = useRef(false)
  const [snapOpen, setSnapOpen] = useState(false)
  const [snapImgs, setSnapImgs] = useState<Array<{ base64: string; mime: string; dataUrl: string }>>([])
  const [scanning, setScanning] = useState(false)
  const [scanErr, setScanErr] = useState('')
  const [summary, setSummary] = useState('')
  const [items, setItems] = useState<DetectedFood[]>([])
  const [keyInput, setKeyInput] = useState(visionKey)
  const [provInput, setProvInput] = useState<'gemini' | 'openai'>(visionProvider)
  const [saveScanAsMeal, setSaveScanAsMeal] = useState(false)
  const [saveScanName, setSaveScanName] = useState('')
  const [correctionNote, setCorrectionNote] = useState('')
  const [editingItemId, setEditingItemId] = useState<string | null>(null)
  const [previewMeal, setPreviewMeal] = useState<{ name: string; photos: string[] } | null>(null)

  // HealthifyMe-style Find / Tell Food state
  const [findOpen, setFindOpen] = useState(false)
  const [findQuery, setFindQuery] = useState('')
  const [findBusy, setFindBusy] = useState(false)
  const [findErr, setFindErr] = useState('')

  // Save Meal & Capture Nutrition Label state
  const labelCameraRef = useRef<HTMLInputElement>(null)
  const labelFileRef = useRef<HTMLInputElement>(null)
  const [savedOpen, setSavedOpen] = useState(false)
  const [sfName, setSfName] = useState('')
  const [sfPortion, setSfPortion] = useState('1 serving')
  const [sfKcal, setSfKcal] = useState('')
  const [sfProtein, setSfProtein] = useState('')
  const [sfCarbs, setSfCarbs] = useState('')
  const [sfFat, setSfFat] = useState('')
  const [sfKeywords, setSfKeywords] = useState('')
  const [sfCapturing, setSfCapturing] = useState(false)
  const [sfErr, setSfErr] = useState('')

  const meals = liveMeals(d)
  const total = dayCalories(d)
  const pct = target > 0 ? total / target : 0
  const over = total > target
  const diff = Math.abs(target - total)

  const totalP = meals.reduce((t, m) => t + (m.protein || 0), 0)
  const totalC = meals.reduce((t, m) => t + (m.carbs || 0), 0)
  const totalF = meals.reduce((t, m) => t + (m.fat || 0), 0)
  const hasMacros = totalP > 0 || totalC > 0 || totalF > 0
  const lastW = latestWeight(getState())
  const curKg = d?.weightKg ?? lastW?.kg ?? 0
  const pTarget = curKg > 0 ? Math.round(curKg * 1.8) : Math.round((target * 0.25) / 4)

  const handleAdd = (e?: React.FormEvent) => {
    e?.preventDefault()
    const val = Number(kcal)
    if (!val || val <= 0) return
    addMeal(name.trim() || 'Meal', val, {
      protein: protein ? Number(protein) : undefined,
      carbs: carbs ? Number(carbs) : undefined,
      fat: fat ? Number(fat) : undefined,
    })
    setName(''); setKcal(''); setProtein(''); setCarbs(''); setFat(''); setAdding(false)
  }

  const handleSaveTarget = (v: number) => {
    if (v >= 500 && v <= 10000) {
      setSettings({ calorieTarget: Math.round(v) })
      setEditingTarget(false)
    }
  }

  const runAnalysis = async (imgs: Array<{ base64: string; mime: string }>, prov: 'gemini' | 'openai', key: string, note?: string) => {
    if (!imgs.length) return
    setScanning(true)
    setScanErr('')
    setItems([])
    setSummary('')
    setSaveScanAsMeal(false)
    setSaveScanName('')
    setEditingItemId(null)
    try {
      const res = await analyzeFoodPhotos(imgs, prov, key, savedFoods, note)
      setSummary(res.summary)
      setItems(res.items)
      setSaveScanName(res.items.length === 1 ? res.items[0].name : res.items.map(x => x.name).join(' + '))
    } catch (err) {
      setScanErr(err instanceof Error ? err.message : String(err))
    } finally {
      setScanning(false)
    }
  }

  const onFilePicked = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || [])
    e.target.value = ''
    const append = snapAppendRef.current
    snapAppendRef.current = false
    if (!files.length) return
    try {
      const compressed = await Promise.all(files.map(f => compressFoodImage(f)))
      const nextImgs = append ? [...snapImgs, ...compressed] : compressed
      setSnapImgs(nextImgs)
      if (!append) setCorrectionNote('')
      setKeyInput(visionKey)
      setProvInput(visionProvider)
      setSnapOpen(true)
      if (visionKey.trim()) {
        void runAnalysis(nextImgs, visionProvider, visionKey, append ? correctionNote : undefined)
      } else {
        setScanErr('')
        setItems([])
      }
    } catch {
      toast('Could not read the selected image(s)', 'error')
    }
  }

  const saveKeyAndScan = () => {
    const kTrim = keyInput.trim()
    if (!kTrim) return
    setSettings({ visionProvider: provInput, visionKey: kTrim })
    if (snapImgs.length) void runAnalysis(snapImgs, provInput, kTrim, correctionNote)
  }

  const onLabelPicked = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    if (!visionKey.trim()) {
      setSfErr('Add your free Gemini API key in Settings or Scan Food first to auto-read labels.')
      return
    }
    setSfCapturing(true)
    setSfErr('')
    try {
      const img = await compressFoodImage(file)
      const res = await analyzeFoodPhoto(img.base64, img.mime, visionProvider, visionKey)
      const totalKcal = res.items.reduce((s, x) => s + x.kcal, 0)
      const totalP = res.items.reduce((s, x) => s + x.protein, 0)
      const totalC = res.items.reduce((s, x) => s + x.carbs, 0)
      const totalF = res.items.reduce((s, x) => s + x.fat, 0)
      const first = res.items[0]
      if (!sfName.trim() && first?.name) setSfName(res.items.length > 1 ? res.items.map(x => x.name).join(' + ') : first.name)
      if (first?.portion) setSfPortion(first.portion)
      setSfKcal(String(totalKcal))
      setSfProtein(String(totalP))
      setSfCarbs(String(totalC))
      setSfFat(String(totalF))
      toast('Nutrition label captured! Review and tap Save.', 'document_scanner')
    } catch (err) {
      setSfErr(err instanceof Error ? err.message : String(err))
    } finally {
      setSfCapturing(false)
    }
  }

  const handleSaveFood = (e?: React.FormEvent) => {
    e?.preventDefault()
    if (!sfName.trim() || !sfKcal || Number(sfKcal) <= 0) return
    saveFoodLabel({
      name: sfName,
      portion: sfPortion || '1 serving',
      kcal: Number(sfKcal),
      protein: Number(sfProtein || 0),
      carbs: Number(sfCarbs || 0),
      fat: Number(sfFat || 0),
      keywords: sfKeywords,
    })
    setSfName('')
    setSfPortion('1 serving')
    setSfKcal('')
    setSfProtein('')
    setSfCarbs('')
    setSfFat('')
    setSfKeywords('')
  }

  const handleFindWithAi = async () => {
    const q = findQuery.trim()
    if (!q || findBusy) return
    if (!visionKey.trim()) {
      setFindErr('Add your free Gemini API key in Settings or Scan Food to use AI meal breakdown.')
      return
    }
    setFindBusy(true)
    setFindErr('')
    try {
      const res = await analyzeFoodText(q, visionProvider, visionKey, savedFoods)
      setFindOpen(false)
      setSnapImgs([])
      setCorrectionNote('')
      setSummary(res.summary)
      setItems(res.items)
      setSaveScanAsMeal(false)
      setSaveScanName(res.items.length === 1 ? res.items[0].name : res.items.map(x => x.name).join(' + '))
      setEditingItemId(null)
      setSnapOpen(true)
    } catch (e) {
      setFindErr(e instanceof Error ? e.message : String(e))
    } finally {
      setFindBusy(false)
    }
  }

  const toggleKeep = (id: string) => setItems(xs => xs.map(x => x.id === id ? { ...x, keep: !x.keep } : x))
  const setQty = (id: string, qty: number) => setItems(xs => xs.map(x => x.id === id ? { ...x, qty } : x))
  const patchItem = (id: string, patch: Partial<DetectedFood>) =>
    setItems(xs => xs.map(x => x.id === id ? { ...x, ...patch } : x))

  const selectedItems = items.filter(x => x.keep)
  const snapTotalKcal = selectedItems.reduce((s, x) => s + Math.round(x.kcal * x.qty), 0)
  const snapTotalP = selectedItems.reduce((s, x) => s + Math.round(x.protein * x.qty), 0)
  const snapTotalC = selectedItems.reduce((s, x) => s + Math.round(x.carbs * x.qty), 0)
  const snapTotalF = selectedItems.reduce((s, x) => s + Math.round(x.fat * x.qty), 0)

  const mealBrief = (() => {
    if (!snapTotalKcal) return null
    const now = new Date()
    const hour = now.getHours()
    const timeStr = now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', hour12: true })
    const remainingAfter = target - total - snapTotalKcal
    const isLate = hour >= 22 || hour < 5
    const protPer100 = (snapTotalP / snapTotalKcal) * 100
    const protLeftAfter = Math.max(0, pTarget - totalP - snapTotalP)

    if (remainingAfter < -150) {
      return {
        level: 'warn' as const,
        icon: 'warning',
        title: 'Skip or cut portion — exceeds daily deficit',
        body: `Logging ${snapTotalKcal} kcal puts you ${Math.abs(remainingAfter).toLocaleString()} kcal over your ${target.toLocaleString()} kcal target. Try 0.5× portion or pick a lighter option.`,
      }
    }
    if (isLate && snapTotalKcal >= 300) {
      return {
        level: 'warn' as const,
        icon: 'bedtime',
        title: `Heavy for ${timeStr} — watch sleep & fat loss`,
        body: `${snapTotalKcal} kcal this late can hurt digestion and sleep quality. If truly hungry, have a half portion or a light high-protein snack.`,
      }
    }
    if (hour < 16 && remainingAfter < Math.round(target * 0.25)) {
      return {
        level: 'caution' as const,
        icon: 'info',
        title: 'Caution — leaves very little for tonight',
        body: `You'll only have ${Math.max(0, remainingAfter).toLocaleString()} kcal left for the rest of the day${snapTotalP < 20 ? ` and just ${snapTotalP}g protein` : ''}. Consider 0.5× or pair with salad/raita.`,
      }
    }
    if (snapTotalKcal >= 350 && protPer100 < 4.5) {
      return {
        level: 'caution' as const,
        icon: 'info',
        title: 'Low protein for these calories',
        body: `${snapTotalKcal} kcal with only ${snapTotalP}g protein (${protLeftAfter}g protein still needed today). Pair with lean meat, eggs, curd, or paneer.`,
      }
    }
    if (remainingAfter < 0) {
      return {
        level: 'caution' as const,
        icon: 'info',
        title: 'Slightly over today’s target',
        body: `Takes you ${Math.abs(remainingAfter)} kcal past your daily goal — trim the portion slightly or add a short walk to stay in deficit.`,
      }
    }
    return {
      level: 'good' as const,
      icon: 'check_circle',
      title: 'Good to take — fits your plan',
      body: `Leaves ${remainingAfter.toLocaleString()} kcal for the rest of the day${snapTotalP >= 15 ? ` and adds a solid ${snapTotalP}g protein` : ''}.${activeKcal > 0 ? ` You’ve also burned ${activeKcal} kcal today.` : ''}`,
    }
  })()

  const logScannedMeal = async () => {
    if (!selectedItems.length) return
    const thumbs = await Promise.all(snapImgs.map(im => makeMealThumb(im.dataUrl)))
    const mainPhoto = thumbs[0]
    if (saveScanAsMeal) {
      const fallbackName = selectedItems.length === 1 ? selectedItems[0].name : selectedItems.map(x => x.name).join(' + ')
      const portion = selectedItems.length === 1
        ? (selectedItems[0].qty !== 1 ? `${selectedItems[0].qty}× ${selectedItems[0].portion}` : selectedItems[0].portion)
        : '1 meal'
      saveFoodLabel({
        name: saveScanName.trim() || fallbackName,
        portion,
        kcal: snapTotalKcal,
        protein: snapTotalP,
        carbs: snapTotalC,
        fat: snapTotalF,
        photo: mainPhoto,
      })
    }
    for (let i = 0; i < selectedItems.length; i++) {
      const it = selectedItems[i]
      const qLabel = it.qty !== 1 ? ` (${it.qty}×)` : ''
      addMeal(`${it.name}${qLabel}`, Math.round(it.kcal * it.qty), {
        protein: Math.round(it.protein * it.qty),
        carbs: Math.round(it.carbs * it.qty),
        fat: Math.round(it.fat * it.qty),
        ...(i === 0 && mainPhoto ? { photo: mainPhoto, photos: thumbs } : {}),
      })
    }
    setSnapOpen(false)
    setSnapImgs([])
    setItems([])
    setSaveScanAsMeal(false)
    setShowList(true)
  }

  return (
    <section className="card calories-card" aria-label="Calorie tracker">
      <div className="work-top">
        <div className="grow">
          <div className="overline">CALORIES TODAY</div>
          <div className="display-sm">
            {total.toLocaleString()}
            <span className="small muted" style={{ fontSize: '0.45em', fontWeight: 600 }}> / {target.toLocaleString()} kcal</span>
          </div>
          <div className="row wrap" style={{ gap: 10, marginTop: 4, fontSize: 13 }}>
            <span>
              <Icon n="local_fire_department" style={{ fontSize: 15, color: 'var(--tertiary)', verticalAlign: '-2px' }} />{' '}
              <b>{activeKcal.toLocaleString()} kcal</b> <span className="muted">burned today</span>
            </span>
            <span className="muted">·</span>
            <span>
              <Icon n="directions_walk" style={{ fontSize: 15, color: 'var(--primary)', verticalAlign: '-2px' }} />{' '}
              <b>{steps.toLocaleString()}</b> <span className="muted">/ {stepsTarget.toLocaleString()} steps</span>
            </span>
          </div>
        </div>
        <div className="row" style={{ gap: 4 }}>
          <IconBtn
            icon="tune"
            title="Set calorie target"
            onClick={() => { setTargetInput(String(target)); setEditingTarget(v => !v); setAdding(false) }}
          />
          <div className="work-ic" style={{ position: 'relative' }}>
            <Shape
              shape={over ? 'burst' : pct >= 0.85 ? 'sunny' : 'clover4'}
              size={100}
              style={{ color: over ? 'var(--error)' : 'var(--tertiary)' }}
            />
            <Icon n="restaurant" fill />
          </div>
        </div>
      </div>

      {/* Hidden inputs for Camera & Gallery */}
      <input ref={cameraRef} type="file" accept="image/*" capture="environment" hidden onChange={onFilePicked} />
      <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={onFilePicked} />
      <input ref={labelCameraRef} type="file" accept="image/*" capture="environment" hidden onChange={onLabelPicked} />
      <input ref={labelFileRef} type="file" accept="image/*" hidden onChange={onLabelPicked} />

      <div className="row wrap" style={{ gap: 6, marginTop: 10, marginBottom: 12 }}>
        <Btn
          size="sm"
          kind="filled"
          icon="photo_camera"
          onClick={() => cameraRef.current?.click()}
        >
          Scan food
        </Btn>
        <IconBtn
          icon="photo_library"
          kind="tonal"
          title="Upload food photo from gallery"
          onClick={() => fileRef.current?.click()}
        />
        <Btn
          size="sm"
          kind="tonal"
          icon="search"
          onClick={() => { setFindErr(''); setFindOpen(true) }}
        >
          Find food
        </Btn>
        <Btn
          size="sm"
          kind="tonal"
          icon="bookmark_add"
          onClick={() => setSavedOpen(true)}
        >
          Save meal{savedFoods.length > 0 ? ` (${savedFoods.length})` : ''}
        </Btn>
        <Btn
          size="sm"
          kind={adding ? 'filled' : 'tonal'}
          icon={adding ? 'close' : 'add'}
          onClick={() => { setAdding(v => !v); setEditingTarget(false) }}
        >
          {adding ? 'Cancel' : 'Manual'}
        </Btn>
        {[100, 250].map(amt => (
          <button key={amt} type="button" className="chip mini" onClick={() => addMeal(`Quick +${amt}`, amt)}>
            +{amt}
          </button>
        ))}
        {meals.length > 0 && (
          <Btn
            size="sm"
            kind="text"
            icon={showList ? 'expand_less' : 'expand_more'}
            onClick={() => setShowList(v => !v)}
          >
            {meals.length} {meals.length === 1 ? 'entry' : 'entries'}
          </Btn>
        )}
      </div>

      {savedFoods.length > 0 && (
        <div className="row wrap" style={{ gap: 6, marginBottom: 10 }}>
          <span className="small muted" style={{ fontSize: 11, fontWeight: 700 }}>SAVED:</span>
            {savedFoods.slice(0, 6).map(sf => (
            <button
              key={sf.id}
              type="button"
              className="chip mini"
              title={`${sf.name} (${sf.portion}) · P:${sf.protein}g C:${sf.carbs}g F:${sf.fat}g`}
              onClick={() => addMeal(`${sf.name} (${sf.portion})`, sf.kcal, { protein: sf.protein, carbs: sf.carbs, fat: sf.fat, photo: sf.photo })}
            >
              + {sf.name} · {sf.kcal}
            </button>
          ))}
        </div>
      )}

      <WavyBar
        value={Math.min(1, pct)}
        height={10}
        color={over ? 'var(--error)' : pct >= 0.85 ? 'var(--tertiary)' : 'var(--primary)'}
        track={over ? 'var(--error-container)' : undefined}
      />

      <div className="work-rows" style={{ marginTop: 8 }}>
        <div className={over ? 'behind' : ''}>
          <Icon n={over ? 'warning' : 'bolt'} />
          <span>
            <b>{diff.toLocaleString()} kcal</b> {over ? 'over target' : 'remaining'}
            {activeKcal > 0 && <> · Net: <b>{Math.max(0, total - activeKcal).toLocaleString()} kcal</b></>}
          </span>
        </div>
        {hasMacros && (
          <div className="small muted">
            <Icon n="pie_chart" />
            <span>P: <b>{totalP}g</b> · C: <b>{totalC}g</b> · F: <b>{totalF}g</b></span>
          </div>
        )}
      </div>

      <AnimatePresence>
        {editingTarget && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={spring}
            style={{ overflow: 'hidden', marginTop: 10 }}
          >
            <div className="sync-box" style={{ padding: 12 }}>
              <div className="field-label" style={{ marginTop: 0 }}>Daily target (kcal)</div>
              <div className="row wrap" style={{ gap: 6, marginBottom: 8 }}>
                {[1500, 1800, 2000, 2200, 2500].map(v => (
                  <button key={v} type="button" className={'chip' + (target === v ? ' on' : '')} onClick={() => handleSaveTarget(v)}>
                    {v}
                  </button>
                ))}
              </div>
              <div className="row" style={{ gap: 8 }}>
                <input
                  type="number"
                  min={500}
                  max={10000}
                  value={targetInput}
                  onChange={e => setTargetInput(e.target.value)}
                  placeholder="Custom kcal"
                  style={{ flex: 1, minWidth: 0, padding: '6px 10px', borderRadius: 8, background: 'var(--surface)', border: '1px solid var(--outline-variant)', color: 'inherit' }}
                />
                <Btn size="sm" onClick={() => handleSaveTarget(Number(targetInput))}>Save</Btn>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {adding && (
          <motion.form
            onSubmit={handleAdd}
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={spring}
            style={{ overflow: 'hidden', marginTop: 12 }}
          >
            <div className="form sync-box" style={{ padding: 12, gap: 10 }}>
              <div className="row two" style={{ gap: 8 }}>
                <Field label="Meal / Food">
                  <input autoFocus value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Chicken & rice" />
                </Field>
                <Field label="Calories (kcal)">
                  <input type="number" min={1} required value={kcal} onChange={e => setKcal(e.target.value)} placeholder="450" />
                </Field>
              </div>
              <div className="row three" style={{ gap: 8 }}>
                <Field label="Protein (g)">
                  <input type="number" min={0} value={protein} onChange={e => setProtein(e.target.value)} placeholder="opt" />
                </Field>
                <Field label="Carbs (g)">
                  <input type="number" min={0} value={carbs} onChange={e => setCarbs(e.target.value)} placeholder="opt" />
                </Field>
                <Field label="Fat (g)">
                  <input type="number" min={0} value={fat} onChange={e => setFat(e.target.value)} placeholder="opt" />
                </Field>
              </div>
              <div className="row" style={{ justifyContent: 'flex-end' }}>
                <Btn type="submit" icon="check" disabled={!kcal || Number(kcal) <= 0}>Add entry</Btn>
              </div>
            </div>
          </motion.form>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showList && meals.length > 0 && (
          <motion.ul
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={spring}
            style={{ listStyle: 'none', padding: 0, margin: '12px 0 0', display: 'flex', flexDirection: 'column', gap: 6, overflow: 'hidden' }}
          >
            {meals.map(m => (
              <li
                key={m.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: '6px 10px',
                  borderRadius: 10,
                  background: 'var(--surface-container-highest)',
                  fontSize: 13,
                }}
              >
                {m.photo && (
                  <button
                    type="button"
                    title="View food photo"
                    onClick={() => setPreviewMeal({ name: m.name, photos: m.photos?.length ? m.photos : [m.photo!] })}
                    style={{ padding: 0, border: 'none', background: 'none', cursor: 'pointer', flexShrink: 0 }}
                  >
                    <img
                      src={m.photo}
                      alt={m.name}
                      style={{ width: 38, height: 38, borderRadius: 8, objectFit: 'cover', display: 'block', border: '1px solid var(--outline-variant)' }}
                    />
                  </button>
                )}
                <span className="muted" style={{ fontSize: 11 }}>
                  {new Date(m.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </span>
                <span className="grow" style={{ fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {m.name}
                </span>
                {(m.protein || m.carbs || m.fat) && (
                  <span className="muted" style={{ fontSize: 11 }}>
                    {[m.protein ? `P:${m.protein}` : '', m.carbs ? `C:${m.carbs}` : '', m.fat ? `F:${m.fat}` : ''].filter(Boolean).join(' ')}
                  </span>
                )}
                <span style={{ fontWeight: 700, whiteSpace: 'nowrap' }}>{m.kcal} kcal</span>
                <IconBtn icon="close" title="Remove meal" onClick={() => removeMeal(m.id)} className="danger" />
              </li>
            ))}
          </motion.ul>
        )}
      </AnimatePresence>

      {/* Steps & Apple Watch Active Burn */}
      <div style={{ marginTop: 14, paddingTop: 12, borderTop: '1px solid var(--outline-variant, rgba(255,255,255,0.08))' }}>
        <div className="row" style={{ gap: 8, marginBottom: 6 }}>
          <Icon n="directions_walk" style={{ color: 'var(--primary)' }} />
          <div className="grow" style={{ fontSize: 13 }}>
            <b>{steps.toLocaleString()}</b>
            <span className="muted"> / {stepsTarget.toLocaleString()} steps</span>
            {activeKcal > 0 && <span className="muted"> · <b>{activeKcal} kcal</b> burned</span>}
          </div>
          <IconBtn
            icon="edit"
            title="Update steps manually"
            onClick={() => { setStepsInput(String(steps || '')); setEditingSteps(v => !v) }}
          />
          <Btn size="sm" kind="tonal" icon="watch" onClick={() => setWatchOpen(true)}>
            Apple Watch
          </Btn>
        </div>
        <WavyBar
          value={stepsTarget > 0 ? Math.min(1, steps / stepsTarget) : 0}
          height={8}
          color={steps >= stepsTarget ? 'var(--tertiary)' : 'var(--secondary)'}
        />

        <AnimatePresence>
          {editingSteps && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={spring}
              style={{ overflow: 'hidden', marginTop: 8 }}
            >
              <div className="row" style={{ gap: 8 }}>
                <input
                  type="number"
                  min={0}
                  value={stepsInput}
                  onChange={e => setStepsInput(e.target.value)}
                  placeholder="Today's steps"
                  style={{ flex: 1, minWidth: 0, padding: '6px 10px', borderRadius: 8, background: 'var(--surface)', border: '1px solid var(--outline-variant)', color: 'inherit' }}
                />
                <Btn size="sm" onClick={() => { setSteps(Number(stepsInput) || 0); setEditingSteps(false) }}>Save</Btn>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Apple Watch / Health Auto-Sync Setup Sheet */}
      <Sheet open={watchOpen} onClose={() => setWatchOpen(false)} title="Apple Watch Steps Sync">
        {(() => {
          const cfg = getSyncCfg()
          const useVercel = isFirebaseUrl(cfg?.url) || (typeof window !== 'undefined' && window.location.protocol === 'https:')
          const netIps = (typeof window !== 'undefined' ? (window as unknown as { __MOMENTUM_NET__?: { ips?: string[]; port?: number } }).__MOMENTUM_NET__?.ips : []) || []
          const netPort = (typeof window !== 'undefined' ? (window as unknown as { __MOMENTUM_NET__?: { ips?: string[]; port?: number } }).__MOMENTUM_NET__?.port : null) || 8787
          const base = useVercel
            ? 'https://momentum-olive-delta.vercel.app'
            : (netIps[0] ? `http://${netIps[0]}:${netPort}` : (cfg?.url || (typeof window !== 'undefined' ? window.location.origin : 'https://momentum-olive-delta.vercel.app')))
          const webhookUrl = cfg ? `${base}/api/health/sync?key=${encodeURIComponent(cfg.token)}` : `${base}/api/health/sync?key=YOUR_SYNC_KEY`
          return (
            <div className="form">
              <p className="small muted" style={{ marginTop: 0 }}>
                Apple Watch automatically saves your Steps and Active Energy to <b>Apple Health</b>. Use iPhone&apos;s built-in <b>Shortcuts</b> app to push them straight into Momentum automatically.
              </p>

              <div className="sync-box" style={{ padding: 12 }}>
                <div className="field-label" style={{ marginTop: 0 }}>1. Copy your Webhook URL</div>
                <div className="row" style={{ gap: 8 }}>
                  <input readOnly value={webhookUrl} style={{ flex: 1, minWidth: 0, fontSize: 12, padding: '6px 8px', borderRadius: 8, background: 'var(--surface)', border: '1px solid var(--outline-variant)', color: 'inherit' }} />
                  <Btn size="sm" icon="content_copy" onClick={() => { navigator.clipboard.writeText(webhookUrl); toast('Webhook URL copied!', 'check') }}>Copy</Btn>
                </div>
              </div>

              <div className="sync-box" style={{ padding: 12 }}>
                <div className="field-label" style={{ marginTop: 0 }}>2. Create this 3-action Shortcut on iPhone</div>
                <ol className="small" style={{ margin: '6px 0 0', paddingLeft: 18, lineHeight: 1.6 }}>
                  <li>Open <b>Shortcuts</b> app → tap <b>+</b> → add <b>Find Health Samples</b>: Type = <b>Steps</b>, Start Date = <b>is today</b>.</li>
                  <li>Add <b>Calculate Statistics</b> (<b>Sum</b> of Health Samples). <i>(Optional: repeat for <b>Active Energy</b>).</i></li>
                  <li>Add <b>Get Contents of URL</b> → paste the URL above, Method = <b>POST</b>, Request Body = <b>JSON</b>, add field <code>steps</code> (Number) = <i>Sum</i> (and optional <code>activeKcal</code>).</li>
                </ol>
              </div>

              <div className="sync-box" style={{ padding: 12 }}>
                <div className="field-label" style={{ marginTop: 0 }}>3. Make it automatic</div>
                <p className="small muted" style={{ margin: '4px 0 0' }}>
                  In Shortcuts → <b>Automation</b> tab → <b>+</b> → pick <b>Time of Day</b> (e.g. every evening) or <b>App</b> (whenever you open Safari / Momentum), choose <b>Run Immediately</b>, and select your Shortcut.
                </p>
              </div>
            </div>
          )
        })()}
      </Sheet>

      {/* HealthifyMe-style Snap Scanner Review Sheet */}
      <Sheet
        open={snapOpen}
        onClose={() => { setSnapOpen(false); setScanning(false) }}
        title="Snap Meal Analysis"
        actions={
          items.length > 0 ? (
            <>
              <Btn kind="text" onClick={() => fileRef.current?.click()}>Retake</Btn>
              <span className="grow" />
              <Btn icon={saveScanAsMeal ? 'bookmark_added' : 'check'} disabled={!selectedItems.length} onClick={logScannedMeal}>
                {saveScanAsMeal ? `Save & Log ${snapTotalKcal} kcal` : `Log ${snapTotalKcal} kcal`}
              </Btn>
            </>
          ) : undefined
        }
      >
        <div className="form">
          {snapImgs.length > 0 && (
            <div className="form" style={{ gap: 8 }}>
              <div style={{ display: 'flex', gap: 8, overflowX: 'auto', paddingBottom: 2 }}>
                {snapImgs.map((im, idx) => (
                  <div key={idx} style={{ position: 'relative', flex: '0 0 auto', borderRadius: 12, overflow: 'hidden', background: '#000', border: '1px solid var(--outline-variant)' }}>
                    <img src={im.dataUrl} alt={`Meal photo ${idx + 1}`} style={{ height: 130, width: snapImgs.length === 1 ? 240 : 140, objectFit: 'cover', display: 'block' }} />
                    {snapImgs.length > 1 && (
                      <button
                        type="button"
                        title="Remove photo"
                        onClick={() => {
                          const next = snapImgs.filter((_, i) => i !== idx)
                          setSnapImgs(next)
                          if (next.length && visionKey.trim()) void runAnalysis(next, visionProvider, visionKey, correctionNote)
                        }}
                        style={{ position: 'absolute', top: 4, right: 4, width: 22, height: 22, borderRadius: 999, border: 'none', background: 'rgba(0,0,0,0.72)', color: '#fff', cursor: 'pointer', display: 'grid', placeItems: 'center', fontSize: 13 }}
                      >
                        ×
                      </button>
                    )}
                  </div>
                ))}
              </div>
              <div className="row wrap" style={{ gap: 6, alignItems: 'center' }}>
                <Btn size="sm" kind="tonal" icon="add_a_photo" onClick={() => { snapAppendRef.current = true; cameraRef.current?.click() }}>
                  + Add photo
                </Btn>
                <Btn size="sm" kind="tonal" icon="add_photo_alternate" onClick={() => { snapAppendRef.current = true; fileRef.current?.click() }}>
                  + Add from gallery
                </Btn>
                <span className="small muted" style={{ fontSize: 11 }}>Tip: Place food on a digital scale to read exact grams</span>
              </div>
            </div>
          )}

          {(!visionKey || scanErr) && !scanning && (
            <div className="sync-box" style={{ padding: 14 }}>
              {scanErr && (
                <div className="row wrap" style={{ gap: 8, alignItems: 'center', marginBottom: 8 }}>
                  <p className="small err" style={{ margin: 0, flex: 1 }}>{scanErr}</p>
                  {visionKey.trim() && snapImgs.length > 0 && (
                    <Btn size="sm" icon="refresh" onClick={() => void runAnalysis(snapImgs, visionProvider, visionKey, correctionNote)}>
                      Retry
                    </Btn>
                  )}
                </div>
              )}
              <p className="small muted" style={{ marginTop: 0 }}>
                To analyze food photos automatically, connect a free <b>Google Gemini</b> API key (from{' '}
                <a href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer" style={{ color: 'var(--primary)' }}>
                  aistudio.google.com/apikey
                </a>
                ) or OpenAI key. It is saved & synced across all your devices.
              </p>
              <Chips
                value={provInput}
                onChange={v => setProvInput(v)}
                options={[{ v: 'gemini' as const, label: 'Gemini (Free)' }, { v: 'openai' as const, label: 'OpenAI' }]}
              />
              <Field label={provInput === 'gemini' ? 'Gemini API Key' : 'OpenAI API Key'}>
                <input
                  type="password"
                  value={keyInput}
                  onChange={e => setKeyInput(e.target.value)}
                  placeholder={provInput === 'gemini' ? 'AIzaSy...' : 'sk-...'}
                />
              </Field>
              <Btn icon="auto_awesome" disabled={!keyInput.trim()} onClick={saveKeyAndScan}>
                Save Key & Analyze Photo
              </Btn>
            </div>
          )}

          {scanning && (
            <div className="sync-box" style={{ textAlign: 'center', padding: 24 }}>
              <div className="spin" style={{ display: 'inline-block', marginBottom: 8 }}>
                <Icon n="progress_activity" style={{ fontSize: 32, color: 'var(--primary)' }} />
              </div>
              <div style={{ fontWeight: 650 }}>Scanning your meal…</div>
              <div className="small muted">Identifying dishes, estimating portions & macros</div>
            </div>
          )}

          {!scanning && items.length > 0 && (
            <>
              {summary && <p className="small muted" style={{ margin: '4px 0' }}>{summary}</p>}

              <div className="sync-box" style={{ padding: 12, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                <div>
                  <div className="overline">ESTIMATED TOTAL</div>
                  <div className="headline">{snapTotalKcal} kcal</div>
                </div>
                <div className="small muted">
                  P: <b>{snapTotalP}g</b> · C: <b>{snapTotalC}g</b> · F: <b>{snapTotalF}g</b>
                </div>
              </div>

              {mealBrief && (
                <div
                  style={{
                    padding: '10px 12px',
                    borderRadius: 12,
                    background:
                      mealBrief.level === 'good' ? 'var(--primary-container)'
                        : mealBrief.level === 'warn' ? 'var(--error-container)'
                        : 'var(--tertiary-container)',
                    color:
                      mealBrief.level === 'good' ? 'var(--on-primary-container)'
                        : mealBrief.level === 'warn' ? 'var(--on-error-container)'
                        : 'var(--on-tertiary-container)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 4,
                  }}
                >
                  <div style={{ fontWeight: 700, fontSize: 13, display: 'flex', alignItems: 'center', gap: 6 }}>
                    <Icon n={mealBrief.icon} style={{ fontSize: 16 }} /> {mealBrief.title}
                  </div>
                  <div className="small" style={{ lineHeight: 1.45, opacity: 0.95 }}>
                    {mealBrief.body}
                  </div>
                </div>
              )}

              <div
                className="sync-box"
                style={{
                  padding: 10,
                  borderColor: saveScanAsMeal ? 'var(--primary)' : undefined,
                  background: saveScanAsMeal ? 'var(--primary-container)' : undefined,
                  color: saveScanAsMeal ? 'var(--on-primary-container)' : undefined,
                }}
              >
                <div
                  className="row"
                  style={{ gap: 8, cursor: 'pointer', alignItems: 'center' }}
                  onClick={() => setSaveScanAsMeal(v => !v)}
                >
                  <Icon n={saveScanAsMeal ? 'check_box' : 'check_box_outline_blank'} />
                  <div className="grow" style={{ fontSize: 13, fontWeight: 600 }}>
                    Save this as a meal so I don&apos;t need to scan it every time
                  </div>
                </div>
                {saveScanAsMeal && (
                  <div style={{ marginTop: 8 }}>
                    <Field label="Meal name in your Saved Library">
                      <input
                        value={saveScanName}
                        onChange={e => setSaveScanName(e.target.value)}
                        placeholder="e.g. My Morning Oats / Protein Shake"
                      />
                    </Field>
                  </div>
                )}
              </div>

              <div className="sync-box" style={{ padding: 10 }}>
                <div className="small muted" style={{ fontWeight: 700, marginBottom: 6 }}>
                  Wrong food or cooking style? Correct &amp; re-scan:
                </div>
                <div className="row wrap" style={{ gap: 6, marginBottom: 8 }}>
                  {['No oil added', 'Air-fried / grilled', 'Homemade (light oil)', 'Restaurant / extra oil'].map(chip => (
                    <button
                      key={chip}
                      type="button"
                      className="chip mini"
                      onClick={() => {
                        const next = correctionNote.trim() ? `${correctionNote.trim()}, ${chip.toLowerCase()}` : chip
                        setCorrectionNote(next)
                        if (snapImgs.length && visionKey.trim()) void runAnalysis(snapImgs, visionProvider, visionKey, next)
                      }}
                    >
                      {chip}
                    </button>
                  ))}
                </div>
                <div className="row" style={{ gap: 6 }}>
                  <input
                    value={correctionNote}
                    onChange={e => setCorrectionNote(e.target.value)}
                    placeholder="e.g. Paneer bhurji not egg, no oil added, 150g..."
                    style={{ flex: 1, minWidth: 0, padding: '6px 10px', borderRadius: 8, background: 'var(--surface)', border: '1px solid var(--outline-variant)', color: 'inherit', fontSize: 12 }}
                    onKeyDown={e => {
                      if (e.key === 'Enter' && correctionNote.trim() && snapImgs.length && visionKey.trim()) {
                        e.preventDefault()
                        void runAnalysis(snapImgs, visionProvider, visionKey, correctionNote)
                      }
                    }}
                  />
                  <Btn
                    size="sm"
                    icon="refresh"
                    disabled={!correctionNote.trim() || !snapImgs.length || !visionKey.trim()}
                    onClick={() => snapImgs.length && void runAnalysis(snapImgs, visionProvider, visionKey, correctionNote)}
                  >
                    Re-scan
                  </Btn>
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {items.map(it => (
                  <div
                    key={it.id}
                    style={{
                      padding: 12,
                      borderRadius: 14,
                      background: it.keep ? 'var(--surface-container-high)' : 'var(--surface-container)',
                      opacity: it.keep ? 1 : 0.55,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 8,
                    }}
                  >
                    <div className="row" style={{ gap: 10 }}>
                      <IconBtn
                        icon={it.keep ? 'check_box' : 'check_box_outline_blank'}
                        kind="standard"
                        title={it.keep ? 'Exclude item' : 'Include item'}
                        onClick={() => toggleKeep(it.id)}
                      />
                      <div className="grow" style={{ minWidth: 0 }}>
                        <div style={{ fontWeight: 650 }}>{it.name}</div>
                        <div className="small muted">{it.portion}</div>
                      </div>
                      <div style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                        <div style={{ fontWeight: 700 }}>{Math.round(it.kcal * it.qty)} kcal</div>
                        <div className="small muted" style={{ fontSize: 11 }}>
                          P:{Math.round(it.protein * it.qty)} C:{Math.round(it.carbs * it.qty)} F:{Math.round(it.fat * it.qty)}
                        </div>
                      </div>
                      <IconBtn
                        icon={editingItemId === it.id ? 'check' : 'edit'}
                        kind="standard"
                        title="Edit food name or macros"
                        onClick={() => setEditingItemId(cur => cur === it.id ? null : it.id)}
                      />
                      <IconBtn
                        icon="bookmark_add"
                        kind="standard"
                        title="Save this food & nutrition to My Saved Meals"
                        onClick={() => saveFoodLabel({
                          name: it.name,
                          portion: it.portion,
                          kcal: Math.round(it.kcal * it.qty),
                          protein: Math.round(it.protein * it.qty),
                          carbs: Math.round(it.carbs * it.qty),
                          fat: Math.round(it.fat * it.qty),
                        })}
                      />
                    </div>

                    {editingItemId === it.id && (
                      <div className="form" style={{ gap: 8, paddingTop: 6, borderTop: '1px solid var(--outline-variant)' }}>
                        <div className="row two" style={{ gap: 6 }}>
                          <Field label="Food name">
                            <input value={it.name} onChange={e => patchItem(it.id, { name: e.target.value })} />
                          </Field>
                          <Field label="Calories (1×)">
                            <input type="number" min={0} value={it.kcal} onChange={e => patchItem(it.id, { kcal: Math.max(0, Number(e.target.value) || 0) })} />
                          </Field>
                        </div>
                        <div className="row three" style={{ gap: 6 }}>
                          <Field label="Protein (g)">
                            <input type="number" min={0} value={it.protein} onChange={e => patchItem(it.id, { protein: Math.max(0, Number(e.target.value) || 0) })} />
                          </Field>
                          <Field label="Carbs (g)">
                            <input type="number" min={0} value={it.carbs} onChange={e => patchItem(it.id, { carbs: Math.max(0, Number(e.target.value) || 0) })} />
                          </Field>
                          <Field label="Fat (g)">
                            <input type="number" min={0} value={it.fat} onChange={e => patchItem(it.id, { fat: Math.max(0, Number(e.target.value) || 0) })} />
                          </Field>
                        </div>
                      </div>
                    )}

                    {it.keep && (
                      <div className="row wrap" style={{ gap: 6, paddingLeft: 42 }}>
                        <span className="small muted" style={{ marginRight: 4 }}>Portion:</span>
                        {MULT_OPTIONS.map(m => (
                          <button
                            key={m}
                            type="button"
                            className={'chip mini' + (it.qty === m ? ' on' : '')}
                            onClick={() => setQty(it.id, m)}
                          >
                            {m}×
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </Sheet>

      {/* Saved Meals & Captured Nutrition Labels Sheet */}
      <Sheet open={savedOpen} onClose={() => setSavedOpen(false)} title="Save Meal & Nutrition Labels">
        <div className="form" style={{ gap: 12 }}>
          <p className="small muted" style={{ margin: 0, lineHeight: 1.5 }}>
            Capture a product&apos;s <b>nutrition label</b> or enter a meal once. Whenever you snap a photo of it later, Momentum derives the exact calories &amp; macros directly from your saved label.
          </p>

          <div className="sync-box" style={{ padding: 12 }}>
            <div className="row wrap" style={{ gap: 8, marginBottom: 10 }}>
              <Btn
                size="sm"
                kind="filled"
                icon="document_scanner"
                disabled={sfCapturing}
                onClick={() => labelCameraRef.current?.click()}
              >
                {sfCapturing ? 'Reading label…' : 'Capture Nutrition Label'}
              </Btn>
              <Btn
                size="sm"
                kind="tonal"
                icon="photo_library"
                disabled={sfCapturing}
                onClick={() => labelFileRef.current?.click()}
              >
                Upload Label
              </Btn>
            </div>
            {sfErr && <div className="small" style={{ color: 'var(--error)', marginBottom: 8 }}>{sfErr}</div>}

            <form onSubmit={handleSaveFood} className="form" style={{ gap: 10 }}>
              <div className="row two" style={{ gap: 8 }}>
                <Field label="Meal / Product name">
                  <input value={sfName} onChange={e => setSfName(e.target.value)} placeholder="e.g. Amul Protein Lassi" required />
                </Field>
                <Field label="Serving / Portion">
                  <input value={sfPortion} onChange={e => setSfPortion(e.target.value)} placeholder="e.g. 1 pack (200ml)" />
                </Field>
              </div>
              <div className="row two" style={{ gap: 8 }}>
                <Field label="Calories (kcal)">
                  <input type="number" min={1} value={sfKcal} onChange={e => setSfKcal(e.target.value)} placeholder="108" required />
                </Field>
                <Field label="Visual cues (optional)">
                  <input value={sfKeywords} onChange={e => setSfKeywords(e.target.value)} placeholder="blue tetra pack, rose lassi" />
                </Field>
              </div>
              <div className="row three" style={{ gap: 8 }}>
                <Field label="Protein (g)">
                  <input type="number" min={0} value={sfProtein} onChange={e => setSfProtein(e.target.value)} placeholder="15" />
                </Field>
                <Field label="Carbs (g)">
                  <input type="number" min={0} value={sfCarbs} onChange={e => setSfCarbs(e.target.value)} placeholder="6" />
                </Field>
                <Field label="Fat (g)">
                  <input type="number" min={0} value={sfFat} onChange={e => setSfFat(e.target.value)} placeholder="2" />
                </Field>
              </div>
              <div className="row" style={{ justifyContent: 'flex-end' }}>
                <Btn type="submit" icon="bookmark_add" disabled={!sfName.trim() || !sfKcal || Number(sfKcal) <= 0}>
                  Save Meal &amp; Label
                </Btn>
              </div>
            </form>
          </div>

          <div className="field-label" style={{ marginBottom: 0 }}>Saved Library ({savedFoods.length})</div>
          {savedFoods.length === 0 ? (
            <p className="small muted" style={{ margin: 0 }}>No saved meals yet. Capture a nutrition label or save a meal above.</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {savedFoods.map(sf => (
                <div
                  key={sf.id}
                  style={{
                    padding: 10,
                    borderRadius: 12,
                    background: 'var(--surface-container-high)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                  }}
                >
                  <div className="grow" style={{ minWidth: 0 }}>
                    <div className="row" style={{ gap: 8, alignItems: 'center' }}>
                      {sf.photo && (
                        <img
                          src={sf.photo}
                          alt={sf.name}
                          style={{ width: 34, height: 34, borderRadius: 8, objectFit: 'cover', flexShrink: 0 }}
                        />
                      )}
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontWeight: 650 }}>{sf.name}</div>
                        <div className="small muted">
                          {sf.portion} · <b>{sf.kcal} kcal</b> · P:{sf.protein}g C:{sf.carbs}g F:{sf.fat}g
                        </div>
                      </div>
                    </div>
                  </div>
                  <Btn
                    size="sm"
                    kind="tonal"
                    icon="add"
                    onClick={() => {
                      addMeal(`${sf.name} (${sf.portion})`, sf.kcal, { protein: sf.protein, carbs: sf.carbs, fat: sf.fat, photo: sf.photo })
                      setSavedOpen(false)
                    }}
                  >
                    Log
                  </Btn>
                  <IconBtn icon="delete" kind="standard" title="Delete saved meal" onClick={() => removeSavedFood(sf.id)} />
                </div>
              ))}
            </div>
          )}
        </div>
      </Sheet>

      {/* Logged Meal Photo Preview Sheet */}
      <Sheet open={!!previewMeal} onClose={() => setPreviewMeal(null)} title={previewMeal?.name || 'Meal Photo'}>
        <div className="form" style={{ gap: 10 }}>
          {previewMeal?.photos.map((src, idx) => (
            <img
              key={idx}
              src={src}
              alt={`${previewMeal.name} ${idx + 1}`}
              style={{ width: '100%', maxHeight: 340, objectFit: 'contain', borderRadius: 14, background: '#000' }}
            />
          ))}
        </div>
      </Sheet>

      {/* HealthifyMe-style Find / Tell Food in Text Sheet */}
      <Sheet open={findOpen} onClose={() => setFindOpen(false)} title="Find or Tell Food">
        <div className="form" style={{ gap: 12 }}>
          <div className="row" style={{ gap: 8 }}>
            <input
              autoFocus
              value={findQuery}
              onChange={e => setFindQuery(e.target.value)}
              placeholder="e.g. 2 idlis with sambar, 150g paneer, 2 boiled eggs..."
              style={{ flex: 1, minWidth: 0, padding: '8px 12px', borderRadius: 10, background: 'var(--surface)', border: '1px solid var(--outline-variant)', color: 'inherit', fontSize: 13 }}
              onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); void handleFindWithAi() } }}
            />
            <Btn
              size="sm"
              icon="auto_awesome"
              disabled={!findQuery.trim() || findBusy}
              onClick={() => void handleFindWithAi()}
            >
              {findBusy ? 'Finding…' : 'AI Find'}
            </Btn>
          </div>
          {findErr && <div className="small err">{findErr}</div>}

          <div className="small muted" style={{ fontSize: 11 }}>
            Tap a food below for instant logging, or type a full meal and tap <b>AI Find</b> for a complete macro breakdown &amp; diet verdict.
          </div>

          {(() => {
            const matches = searchFoodDb(findQuery, savedFoods)
            if (!matches.length) {
              return (
                <div className="sync-box" style={{ padding: 14, textAlign: 'center' }}>
                  <p className="small muted" style={{ margin: '0 0 8px' }}>
                    No exact match in quick list for &ldquo;{findQuery}&rdquo;.
                  </p>
                  <Btn size="sm" icon="auto_awesome" disabled={findBusy} onClick={() => void handleFindWithAi()}>
                    {findBusy ? 'Finding…' : `Ask AI for "${findQuery}"`}
                  </Btn>
                </div>
              )
            }
            return (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 380, overflowY: 'auto' }}>
                {matches.map(it => (
                  <div
                    key={it.id}
                    style={{
                      padding: '8px 10px',
                      borderRadius: 12,
                      background: 'var(--surface-container-high)',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 8,
                    }}
                  >
                    <div className="grow" style={{ minWidth: 0 }}>
                      <div style={{ fontWeight: 650, fontSize: 13, display: 'flex', alignItems: 'center', gap: 6 }}>
                        <span>{it.name}</span>
                        {it.saved && <span className="chip mini" style={{ fontSize: 10, padding: '1px 6px' }}>Saved</span>}
                      </div>
                      <div className="small muted" style={{ fontSize: 11 }}>
                        {it.portion} · <b>{it.kcal} kcal</b> · P:{it.protein}g C:{it.carbs}g F:{it.fat}g
                      </div>
                    </div>
                    <div className="row" style={{ gap: 4 }}>
                      {[0.5, 1, 2].map(mult => (
                        <button
                          key={mult}
                          type="button"
                          className="chip mini"
                          title={`Log ${mult}× (${Math.round(it.kcal * mult)} kcal)`}
                          onClick={() => {
                            const label = mult === 1 ? `${it.name} (${it.portion})` : `${it.name} (${mult}× ${it.portion})`
                            addMeal(label, Math.round(it.kcal * mult), {
                              protein: Math.round(it.protein * mult),
                              carbs: Math.round(it.carbs * mult),
                              fat: Math.round(it.fat * mult),
                            })
                            setFindOpen(false)
                          }}
                        >
                          {mult === 1 ? '+1×' : `${mult}×`}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )
          })()}
        </div>
      </Sheet>
    </section>
  )
}
