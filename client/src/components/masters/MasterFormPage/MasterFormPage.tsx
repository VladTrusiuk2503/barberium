import React, { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import styles from './MasterFormPage.module.css';
import Button from '../../common/Button/Button';
import BackHeader from '../../common/Header/BackHeader';
import DeleteConfirmationModal from '../../common/DeleteConfirmationModal/DeleteConfirmationModal';
import type {
    Master,
    MasterCreateUpdateModel,
    Service,
    WorkingDay,
    WorkingTimeSlot,
    MasterServicePricing,
} from '../../types';
import {
    fetchMasterDetails,
    createMaster,
    updateMaster,
    deleteMaster,
    fetchAllServices,
    uploadMasterAvatar
} from '../../../api/masterApi';
import { fetchCurrentLocation } from '../../../api/locationApi';
import { DEFAULT_AVATAR_PATH, resolveMediaUrl, toStoredMediaPath } from '../../../config/apiBaseUrl';
import { getLocationIdFromToken } from '../../../utils/auth';
import { FormSkeleton } from '../../common/Skeleton';
import { dispatchOnboardingTipsRefresh } from '../../adminLoginPage/OnboardingTipsWidget';

interface MasterFormProps {
    isNew: boolean;
}

// Кастомний TimePicker з AM/PM форматом
const TimePicker12Hour: React.FC<{
    value: string;
    onChange: (time24: string) => void;
    disabled?: boolean;
}> = ({ value, onChange, disabled }) => {
    const parseTime = (time24: string) => {
        if (!time24) return { hour12: 9, minute: 0, period: 'AM' as const };
        const [hours, minutes] = time24.split(':');
        const hour = parseInt(hours, 10);
        const period = hour >= 12 ? 'PM' : 'AM';
        const hour12 = hour % 12 || 12;
        return { hour12, minute: parseInt(minutes, 10), period: period as 'AM' | 'PM' };
    };
    
    const [timeState, setTimeState] = useState(() => parseTime(value));
    const isInternalUpdate = useRef(false);
    
    useEffect(() => {
        if (!isInternalUpdate.current) {
            setTimeState(parseTime(value));
        }
        isInternalUpdate.current = false;
    }, [value]);
    
    const handleChange = (updates: Partial<typeof timeState>) => {
        const newState = { ...timeState, ...updates };
        setTimeState(newState);
        
        let hour24 = newState.hour12;
        if (newState.period === 'PM' && newState.hour12 !== 12) {
            hour24 = newState.hour12 + 12;
        } else if (newState.period === 'AM' && newState.hour12 === 12) {
            hour24 = 0;
        }
        
        const time24 = `${hour24.toString().padStart(2, '0')}:${newState.minute.toString().padStart(2, '0')}`;
        
        isInternalUpdate.current = true;
        onChange(time24);
    };
    
    const hours = Array.from({ length: 12 }, (_, i) => i + 1);
    const minutes = [0, 15, 30, 45];
    
    return (
        <div className={styles.timePickerContainer}>
            <select
                value={timeState.hour12}
                onChange={(e) => handleChange({ hour12: parseInt(e.target.value) })}
                disabled={disabled}
                className={styles.timeSelect}
            >
                {hours.map(h => (
                    <option key={h} value={h}>{h}</option>
                ))}
            </select>
            <span className={styles.timeSeparator}>:</span>
            <select
                value={timeState.minute}
                onChange={(e) => handleChange({ minute: parseInt(e.target.value) })}
                disabled={disabled}
                className={styles.minuteSelect}
            >
                {minutes.map(m => (
                    <option key={m} value={m}>{m.toString().padStart(2, '0')}</option>
                ))}
            </select>
            <select
                value={timeState.period}
                onChange={(e) => handleChange({ period: e.target.value as 'AM' | 'PM' })}
                disabled={disabled}
                className={styles.periodSelect}
            >
                <option value="AM">AM</option>
                <option value="PM">PM</option>
            </select>
        </div>
    );
};

// Simplified working day interface with just start, end, and break
interface SimplifiedWorkingDay {
    day: number;
    dayName: string;
    isWorking: boolean;
    startTime: string;
    endTime: string;
    hasBreak: boolean;
    breakStart?: string;
    breakEnd?: string;
}

const initializeWorkSchedule = (initialSchedule: WorkingDay[] = []): SimplifiedWorkingDay[] => {
    const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
    
    return days.map((dayName, index) => {
        const dayOfWeek = index + 1;
        const initialDay = initialSchedule.find(d => d.day === dayOfWeek);
        
        if (initialDay) {
            const isWorking = initialDay.isWorking;
            
            if (!isWorking) {
                return {
                    day: dayOfWeek,
                    dayName: dayName,
                    isWorking: false,
                    startTime: "09:00",
                    endTime: "18:00",
                    hasBreak: false
                };
            }
            
            if (initialDay.slots && initialDay.slots.length > 0) {
                const hasBreak = initialDay.slots.length === 2;
                
                if (hasBreak) {
                    return {
                        day: dayOfWeek,
                        dayName: dayName,
                        isWorking: true,
                        startTime: initialDay.slots[0].startTime,
                        endTime: initialDay.slots[1].endTime,
                        hasBreak: true,
                        breakStart: initialDay.slots[0].endTime,
                        breakEnd: initialDay.slots[1].startTime
                    };
                } else if (initialDay.slots.length === 1) {
                    return {
                        day: dayOfWeek,
                        dayName: dayName,
                        isWorking: true,
                        startTime: initialDay.slots[0].startTime,
                        endTime: initialDay.slots[0].endTime,
                        hasBreak: false
                    };
                }
            }
        }
        
        return {
            day: dayOfWeek,
            dayName: dayName,
            isWorking: false,
            startTime: "09:00",
            endTime: "18:00",
            hasBreak: false
        };
    });
};

const convertToWorkingDays = (simplifiedSchedule: SimplifiedWorkingDay[]): WorkingDay[] => {
    return simplifiedSchedule
        .filter(day => day.isWorking)
        .map((day) => {
            const slots: WorkingTimeSlot[] = [];
            
            slots.push({
                startTime: day.startTime,
                endTime: day.hasBreak && day.breakStart ? day.breakStart : day.endTime
            });
            
            if (day.hasBreak && day.breakStart && day.breakEnd) {
                slots.push({
                    startTime: day.breakEnd,
                    endTime: day.endTime
                });
            }
            
            return {
                id: day.day,
                day: day.day,
                isWorking: true,
                slots: slots
            };
        });
};

// Функція для конвертації UTC в локальний час
const convertUTCToLocalTime = (utcTime: string, timeZone: string): string => {
    if (!utcTime) return "09:00";
    
    try {
        const [hours, minutes] = utcTime.split(':').map(Number);
        const today = new Date();
        
        const utcDate = new Date(Date.UTC(today.getFullYear(), today.getMonth(), today.getDate(), hours, minutes));
        const localDate = new Date(utcDate.toLocaleString('en-US', { timeZone }));
        
        return `${localDate.getHours().toString().padStart(2, '0')}:${localDate.getMinutes().toString().padStart(2, '0')}`;
    } catch (error) {
        console.error('Error converting UTC to local:', error);
        return utcTime;
    }
};

// Функція для конвертації всього розкладу з UTC в локальний час
const convertScheduleFromUTCToLocal = (schedule: WorkingDay[], timeZone: string): SimplifiedWorkingDay[] => {
    const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
    
    return days.map((dayName, index) => {
        const dayOfWeek = index + 1;
        const apiDay = schedule.find(d => d.day === dayOfWeek);
        
        if (!apiDay || !apiDay.isWorking) {
            return {
                day: dayOfWeek,
                dayName: dayName,
                isWorking: false,
                startTime: "09:00",
                endTime: "18:00",
                hasBreak: false
            };
        }
        
        const slots = apiDay.slots || [];
        const hasBreak = slots.length === 2;
        
        if (hasBreak && slots.length >= 2) {
            const startTimeLocal = convertUTCToLocalTime(slots[0].startTime, timeZone);
            const breakEndLocal = convertUTCToLocalTime(slots[1].startTime, timeZone);
            const breakStartLocal = convertUTCToLocalTime(slots[0].endTime, timeZone);
            const endTimeLocal = convertUTCToLocalTime(slots[1].endTime, timeZone);
            
            return {
                day: dayOfWeek,
                dayName: dayName,
                isWorking: true,
                startTime: startTimeLocal,
                endTime: endTimeLocal,
                hasBreak: true,
                breakStart: breakStartLocal,
                breakEnd: breakEndLocal
            };
        } else if (slots.length === 1) {
            const startTimeLocal = convertUTCToLocalTime(slots[0].startTime, timeZone);
            const endTimeLocal = convertUTCToLocalTime(slots[0].endTime, timeZone);
            
            return {
                day: dayOfWeek,
                dayName: dayName,
                isWorking: true,
                startTime: startTimeLocal,
                endTime: endTimeLocal,
                hasBreak: false
            };
        }
        
        return {
            day: dayOfWeek,
            dayName: dayName,
            isWorking: false,
            startTime: "09:00",
            endTime: "18:00",
            hasBreak: false
        };
    });
};

const MasterFormPage: React.FC<MasterFormProps> = ({ isNew }) => {
    const { id } = useParams<{ id: string }>();
    const masterId = id ? Number(id) : null;
    const navigate = useNavigate();
    const fileInputRef = useRef<HTMLInputElement>(null);

    const [initialMaster, setInitialMaster] = useState<Master | null>(null);
    const [allServices, setAllServices] = useState<Service[]>([]);
    const [name, setName] = useState('');
    const [isActive, setIsActive] = useState(true);
    const [avatarUrl, setAvatarUrl] = useState('');
    const [storedAvatarPath, setStoredAvatarPath] = useState('');
    const [workSchedule, setWorkSchedule] = useState<SimplifiedWorkingDay[]>(initializeWorkSchedule());
    const [initialWorkSchedule, setInitialWorkSchedule] = useState<SimplifiedWorkingDay[]>(initializeWorkSchedule());
    const [servicePricing, setServicePricing] = useState<MasterServicePricing[]>([]);
    const [initialServicePricing, setInitialServicePricing] = useState<MasterServicePricing[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [hasChanges, setHasChanges] = useState(false);
    const [saveLoading, setSaveLoading] = useState(false);
    const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
    const [avatarFile, setAvatarFile] = useState<File | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [formInitialized, setFormInitialized] = useState(false);

    const getDefaultAvatar = () => DEFAULT_AVATAR_PATH;

    const compareSchedules = (schedule1: SimplifiedWorkingDay[], schedule2: SimplifiedWorkingDay[]): boolean => {
        if (schedule1.length !== schedule2.length) return false;
        
        for (let i = 0; i < schedule1.length; i++) {
            const day1 = schedule1[i];
            const day2 = schedule2[i];
            
            if (day1.day !== day2.day || 
                day1.isWorking !== day2.isWorking ||
                day1.startTime !== day2.startTime ||
                day1.endTime !== day2.endTime ||
                day1.hasBreak !== day2.hasBreak) {
                return false;
            }
            
            if (day1.hasBreak && day2.hasBreak) {
                if (day1.breakStart !== day2.breakStart || day1.breakEnd !== day2.breakEnd) {
                    return false;
                }
            }
        }
        
        return true;
    };

    const comparePricing = (pricing1: MasterServicePricing[], pricing2: MasterServicePricing[]): boolean => {
        if (pricing1.length !== pricing2.length) return false;
        
        const sorted1 = [...pricing1].sort((a, b) => a.serviceId - b.serviceId);
        const sorted2 = [...pricing2].sort((a, b) => a.serviceId - b.serviceId);
        
        for (let i = 0; i < sorted1.length; i++) {
            if (sorted1[i].serviceId !== sorted2[i].serviceId) return false;
            
            const price1 = sorted1[i].customPrice;
            const price2 = sorted2[i].customPrice;
            
            if (price1 === undefined && price2 === undefined) continue;
            if (price1 === undefined || price2 === undefined) return false;
            if (price1 !== price2) return false;
        }
        
        return true;
    };

    useEffect(() => {
        const loadData = async () => {
            if (!isNew && masterId && !formInitialized) {
                try {
                    const [services, master, currentLocation] = await Promise.all([
                        fetchAllServices(),
                        fetchMasterDetails(masterId),
                        fetchCurrentLocation(),
                    ]);
                    setAllServices(services);

                    setInitialMaster(master);
                    setName(master.name);
                    setIsActive(master.isActive);

                    const timeZone = currentLocation.timeZone || 'America/New_York';
                    const scheduleInLocalTime = convertScheduleFromUTCToLocal(master.workSchedule || [], timeZone);
                    setWorkSchedule(scheduleInLocalTime);
                    setInitialWorkSchedule(scheduleInLocalTime);
                    
                    if (master.avatarUrl && master.avatarUrl.trim() !== '') {
                        setStoredAvatarPath(master.avatarUrl);
                        setAvatarUrl(resolveMediaUrl(master.avatarUrl, getDefaultAvatar()));
                    } else {
                        setStoredAvatarPath('');
                        setAvatarUrl(getDefaultAvatar());
                    }

                    let pricingData: MasterServicePricing[] = [];
                    if (master.masterServicePricings && Array.isArray(master.masterServicePricings)) {
                        pricingData = master.masterServicePricings.map((p: any) => ({
                            id: p.id || 0,
                            masterId: masterId || 0,
                            serviceId: p.serviceId,
                            customPrice: p.customPrice === null ? undefined : p.customPrice
                        }));
                    }
                    setServicePricing(pricingData);
                    setInitialServicePricing(pricingData);
                    setFormInitialized(true);
                } catch (error) {
                    console.error('Error loading data:', error);
                    setError(`Error loading data: ${error instanceof Error ? error.message : 'Unknown error'}`);
                } finally {
                    setIsLoading(false);
                }
            } else if (isNew && !formInitialized) {
                const services = await fetchAllServices();
                setAllServices(services);
                setAvatarUrl(getDefaultAvatar());
                const defaultSchedule = initializeWorkSchedule([]);
                setWorkSchedule(defaultSchedule);
                setInitialWorkSchedule(defaultSchedule);
                setIsLoading(false);
                setFormInitialized(true);
            }
        };
        
        loadData();
    }, [isNew, masterId, formInitialized]);

    useEffect(() => {
        if (!formInitialized) return;

        let changesDetected: boolean = false;

        if (initialMaster) {
            const nameChanged = name !== initialMaster.name;
            const activeChanged = isActive !== initialMaster.isActive;
            const avatarChanged = avatarFile !== null ||
                storedAvatarPath !== (initialMaster.avatarUrl || '');
            const scheduleChanged = !compareSchedules(workSchedule, initialWorkSchedule);
            const pricingChanged = !comparePricing(servicePricing, initialServicePricing);
            changesDetected = nameChanged || activeChanged || avatarChanged || 
                             scheduleChanged || pricingChanged;
        } else if (isNew) {
            const scheduleChanged = !compareSchedules(workSchedule, initialWorkSchedule);
            const pricingChanged = servicePricing.length > 0;
            const hasName = name.trim() !== '';
            const hasAvatar = avatarFile !== null;
            const statusChanged = !isActive;
            
            changesDetected = hasName || hasAvatar || statusChanged || scheduleChanged || pricingChanged;
        }

        setHasChanges(changesDetected);
    }, [name, isActive, storedAvatarPath, avatarFile, workSchedule, initialWorkSchedule,
        servicePricing, initialServicePricing, initialMaster, formInitialized, isNew]);

    const handleCancel = () => {
        if (hasChanges) {
            if (!window.confirm('You have unsaved changes. Are you sure you want to leave?')) {
                return;
            }
        }
        navigate('/masters');
    };

    const handleAvatarClick = () => {
        fileInputRef.current?.click();
    };

    const handleAvatarUpload = async (file: File) => {
        const allowedExtensions = ['.jpg', '.jpeg', '.png', '.gif', '.webp'];
        const fileExtension = file.name.toLowerCase().substring(file.name.lastIndexOf('.'));
        if (!allowedExtensions.includes(fileExtension)) {
            alert('Please select an image (JPG, PNG, GIF or WebP)');
            return;
        }
        if (file.size > 5 * 1024 * 1024) {
            alert('File size should not exceed 5MB');
            return;
        }
        
        setAvatarFile(file);
        const previewUrl = URL.createObjectURL(file);
        setAvatarUrl(previewUrl);
    };

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (file) {
            handleAvatarUpload(file);
        }
        if (fileInputRef.current) {
            fileInputRef.current.value = '';
        }
    };

    const handleToggleWorkingDay = (dayIndex: number) => {
        setWorkSchedule(prev => prev.map((day, i) => 
            i === dayIndex ? { ...day, isWorking: !day.isWorking } : day
        ));
    };

    const handleStartTimeChange = (dayIndex: number, value: string) => {
        setWorkSchedule(prev => prev.map((day, i) => 
            i === dayIndex ? { ...day, startTime: value } : day
        ));
    };

    const handleEndTimeChange = (dayIndex: number, value: string) => {
        setWorkSchedule(prev => prev.map((day, i) => 
            i === dayIndex ? { ...day, endTime: value } : day
        ));
    };

    const handleBreakToggle = (dayIndex: number) => {
        setWorkSchedule(prev => prev.map((day, i) => {
            if (i === dayIndex) {
                const hasBreak = !day.hasBreak;
                if (hasBreak && !day.breakStart) {
                    return {
                        ...day,
                        hasBreak: true,
                        breakStart: "13:00",
                        breakEnd: "14:00"
                    };
                }
                return { ...day, hasBreak };
            }
            return day;
        }));
    };

    const handleBreakStartChange = (dayIndex: number, value: string) => {
        setWorkSchedule(prev => prev.map((day, i) => 
            i === dayIndex ? { ...day, breakStart: value } : day
        ));
    };

    const handleBreakEndChange = (dayIndex: number, value: string) => {
        setWorkSchedule(prev => prev.map((day, i) => 
            i === dayIndex ? { ...day, breakEnd: value } : day
        ));
    };

    const handleApplyScheduleToAllDays = (sourceIndex: number) => {
        setWorkSchedule(prev => {
            const source = prev[sourceIndex];
            return prev.map((day, i) =>
                i === sourceIndex
                    ? day
                    : {
                        ...day,
                        isWorking: source.isWorking,
                        startTime: source.startTime,
                        endTime: source.endTime,
                        hasBreak: source.hasBreak,
                        breakStart: source.breakStart,
                        breakEnd: source.breakEnd,
                    }
            );
        });
    };

    const handleServiceToggle = (serviceId: number) => {
        setServicePricing(prev => {
            const exists = prev.find(p => p.serviceId === serviceId);
            if (exists) {
                return prev.filter(p => p.serviceId !== serviceId);
            } else {
                return [...prev, { 
                    id: 0,
                    masterId: masterId || 0,
                    serviceId: serviceId, 
                    customPrice: undefined
                }];
            }
        });
    };
    
    const handleCustomPriceChange = (serviceId: number, value: string) => {
        const price = value === '' ? undefined : Number(value);
        setServicePricing(prev => prev.map(p => 
            p.serviceId === serviceId ? { ...p, customPrice: price } : p
        ));
    };

    const getServicePricing = (serviceId: number): MasterServicePricing | undefined => {
        return servicePricing.find(p => p.serviceId === serviceId);
    };
    
    const handleSave = async () => {
        if (!name.trim()) {
            alert("Please enter full name.");
            return;
        }

        const filteredSchedule = convertToWorkingDays(workSchedule);

        const payload: MasterCreateUpdateModel = {
            name: name.trim(),
            isActive: isActive,
            avatarUrl: toStoredMediaPath(storedAvatarPath),
            workSchedule: filteredSchedule,
            servicePricing: servicePricing.map(sp => ({
                id: sp.id,
                masterId: masterId || 0,
                serviceId: sp.serviceId,
                customPrice: sp.customPrice
            })),
            locationId: getLocationIdFromToken(),
        };

        setSaveLoading(true);
        try {
            if (isNew) {
                let createdMaster = await createMaster({
                    ...payload,
                    avatarUrl: ''
                });
                
                if (avatarFile && createdMaster.id) {
                    try {
                        const uploadedAvatarUrl = await uploadMasterAvatar(createdMaster.id, avatarFile);
                        await updateMaster(createdMaster.id, {
                            ...payload,
                            avatarUrl: toStoredMediaPath(uploadedAvatarUrl)
                        });
                    } catch (uploadError: any) {
                        console.warn('Avatar upload failed', uploadError.message);
                    }
                }
                dispatchOnboardingTipsRefresh();
                navigate('/masters');
            } else if (masterId) {
                if (avatarFile) {
                    try {
                        const uploadedAvatarUrl = await uploadMasterAvatar(masterId, avatarFile);
                        payload.avatarUrl = toStoredMediaPath(uploadedAvatarUrl);
                    } catch (uploadError: any) {
                        console.warn('Avatar upload failed', uploadError.message);
                    }
                } else if (initialMaster?.avatarUrl) {
                    payload.avatarUrl = toStoredMediaPath(initialMaster.avatarUrl);
                } else {
                    payload.avatarUrl = '';
                }
                await updateMaster(masterId, payload);
                navigate('/masters');
            }
        } catch (error: any) {
            console.error('Error saving:', error);
            alert(`Error saving: ${error.message || 'Unknown error'}`);
        } finally {
            setSaveLoading(false);
        }
    };

    const handleDelete = async () => {
        if (!masterId) return;
        try {
            await deleteMaster(masterId);
            setIsModalOpen(false);
            navigate('/masters');
        } catch (error: any) {
            console.error('Error deleting:', error);
            alert(`Error deleting: ${error.message}`);
        }
    };

    const renderHeaderActions = () => (
        <div className={styles.formPage__headerActions}>
            <Button 
                variant="primary" 
                onClick={handleSave} 
                disabled={!hasChanges || saveLoading}
                size="small"
            >
                {isNew ? 'Create' : 'Save'}
            </Button>
        </div>
    );

    if (isLoading) return <FormSkeleton fields={5} withAvatar />;
    if (error && !isNew) return <div className={styles.error}>Error: {error}</div>;

    const pageTitle = isNew ? 'New Barber' : name || 'Barber';

    return (
        <div className={styles.formPage}>
            <BackHeader 
                title={pageTitle}
                onBackClick={handleCancel}
                desktopAction={renderHeaderActions()}
                showMenu={true}
                showSearch={false}
            />
            <div className={styles.formPage__content}>
                <div className={styles.formPage__avatarSection}>
                    <div 
                        className={`${styles.formPage__avatarPlaceholder} ${isUploadingAvatar ? styles.uploading : ''}`}
                        onClick={handleAvatarClick}
                    >
                        {isUploadingAvatar ? (
                            <div className={styles.uploadingOverlay}>
                                <div className={styles.spinner}></div>
                                <span>Uploading...</span>
                            </div>
                        ) : (
                            <>
                                <img 
                                    src={avatarUrl || getDefaultAvatar()} 
                                    alt="Avatar" 
                                    className={!avatarUrl || avatarUrl === getDefaultAvatar() ? styles.defaultCameraIcon : styles.avatarImage}
                                    onError={(e) => {
                                        e.currentTarget.src = getDefaultAvatar();
                                        e.currentTarget.className = styles.defaultCameraIcon;
                                    }}
                                />
                                <span>{avatarUrl && avatarUrl !== getDefaultAvatar() ? 'Change photo' : 'Add photo'}</span>
                            </>
                        )}
                    </div>
                    <p className={styles.formPage__avatarHint}>JPG, PNG, GIF or WebP, max 5MB</p>
                    <input 
                        ref={fileInputRef}
                        type="file" 
                        accept="image/jpeg,image/png,image/gif,image/webp" 
                        style={{ display: 'none' }}
                        onChange={handleFileChange}
                    />
                    <input 
                        type="text"
                        name="name"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Enter full name"
                        className={styles.formPage__input}
                        required
                    />
                </div>

                {!isNew && (
                    <div className={styles.formPage__toggleItem}>
                        <div className={styles.formPage__toggleLabelWrapper}>
                            <span className={styles.formPage__toggleLabel}>Profile status</span>
                            <div className={styles.formPage__tooltipContainer}>
                                <span className={styles.formPage__tooltipIconHighlight}>
                                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                                        <path d="M12 22C17.5228 22 22 17.5228 22 12C22 6.47715 17.5228 2 12 2C6.47715 2 2 6.47715 2 12C2 17.5228 6.47715 22 12 22Z" stroke="white" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                                        <path d="M12 16V12" stroke="white" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                                        <path d="M12 8H12.01" stroke="white" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                                    </svg>
                                </span>
                                <div className={styles.formPage__tooltipCard}>
                                    <div className={styles.formPage__tooltipCardTitle}>What is profile status?</div>
                                    <div className={styles.formPage__tooltipCardText}>
                                        When status is <strong>Inactive</strong>, this barber:
                                        <ul>
                                            <li>Won't appear in online booking</li>
                                            <li>Won't be available for appointments</li>
                                        </ul>
                                    </div>
                                </div>
                            </div>
                        </div>
                        <span className={styles.formPage__toggleStatus}>{isActive ? 'Active profile' : 'Inactive profile'}</span>
                        <label className={styles.formPage__switch}>
                            <input 
                                type="checkbox" 
                                checked={isActive}
                                onChange={() => setIsActive(prev => !prev)}
                            />
                            <span className={styles.formPage__slider} />
                        </label>
                    </div>
                )}

                <h3 className={styles.formPage__subHeader}>Work schedule</h3>
                {workSchedule.map((day, dayIndex) => (
                    <div key={day.day} className={styles.formPage__scheduleCard}>
                        <div className={styles.formPage__scheduleHeader}>
                            <span className={styles.formPage__dayName}>{day.dayName}</span>
                            <label className={styles.formPage__switch}>
                                <input 
                                    type="checkbox" 
                                    checked={day.isWorking} 
                                    onChange={() => handleToggleWorkingDay(dayIndex)} 
                                />
                                <span className={styles.formPage__slider} />
                            </label>
                        </div>
                            
                        {day.isWorking && (
                            <>
                                <div className={styles.formPage__scheduleRow}>
                                    <div className={styles.formPage__timeRange}>
                                        <TimePicker12Hour
                                            value={day.startTime}
                                            onChange={(newTime) => handleStartTimeChange(dayIndex, newTime)}
                                            disabled={!day.isWorking}
                                        />
                                        <span className={styles.formPage__timeDash}>—</span>
                                        <TimePicker12Hour
                                            value={day.endTime}
                                            onChange={(newTime) => handleEndTimeChange(dayIndex, newTime)}
                                            disabled={!day.isWorking}
                                        />
                                    </div>
                                </div>

                                <label className={styles.formPage__breakCheckbox}>
                                    <input
                                        type="checkbox"
                                        checked={day.hasBreak}
                                        onChange={() => handleBreakToggle(dayIndex)}
                                        disabled={!day.isWorking}
                                    />
                                    <span>Break</span>
                                </label>
                        
                                {day.hasBreak && (
                                    <div className={styles.formPage__breakRow}>
                                        <span className={styles.formPage__breakLabel}>Break time:</span>
                                        <div className={styles.formPage__breakTimeRange}>
                                            <TimePicker12Hour
                                                value={day.breakStart || "13:00"}
                                                onChange={(newTime) => handleBreakStartChange(dayIndex, newTime)}
                                                disabled={!day.isWorking}
                                            />
                                            <span className={styles.formPage__timeDash}>—</span>
                                            <TimePicker12Hour
                                                value={day.breakEnd || "14:00"}
                                                onChange={(newTime) => handleBreakEndChange(dayIndex, newTime)}
                                                disabled={!day.isWorking}
                                            />
                                        </div>
                                    </div>
                                )}

                                <button
                                    type="button"
                                    className={styles.formPage__applyScheduleBtn}
                                    onClick={() => handleApplyScheduleToAllDays(dayIndex)}
                                >
                                    Apply to all days
                                </button>
                            </>
                        )}
                    </div>
                ))}

                <h3 className={styles.formPage__subHeader}>Services</h3>
                {allServices.map(service => {
                    const pricing = getServicePricing(service.id);
                    const isAttached = !!pricing;
                    const hasCustomPrice = pricing?.customPrice !== undefined && pricing.customPrice > 0;
                    
                    return (
                        <div key={service.id} className={styles.formPage__serviceItem}>
                            <div className={styles.formPage__serviceHeader}>
                                <span className={styles.formPage__toggleLabel}>{service.name}</span>
                                <label className={styles.formPage__switch}>
                                    <input 
                                        type="checkbox" 
                                        checked={isAttached}
                                        onChange={() => handleServiceToggle(service.id)}
                                    />
                                    <span className={styles.formPage__slider} />
                                </label>
                            </div>
                            
                            {isAttached && (
                                <div className={styles.formPage__pricingSection}>
                                    <div className={styles.formPage__pricingInfo}>
                                        <span className={styles.formPage__basePriceDisplay}>
                                            Service price: {service.price} USD
                                        </span>
                                    </div>
                                    
                                    <div className={styles.formPage__customPriceToggle}>
                                        <label className={styles.formPage__checkboxLabel}>
                                            <input
                                                type="checkbox"
                                                checked={hasCustomPrice}
                                                onChange={(e) => {
                                                    if (e.target.checked) {
                                                        handleCustomPriceChange(service.id, service.price.toString());
                                                    } else {
                                                        handleCustomPriceChange(service.id, '');
                                                    }
                                                }}
                                            />
                                            <span>Set custom price for this master</span>
                                        </label>
                                    </div>
                                    
                                    {hasCustomPrice && (
                                        <div className={styles.formPage__customPriceInputWrapper}>
                                            <input 
                                                type="number"
                                                value={pricing.customPrice || ''}
                                                onChange={(e) => handleCustomPriceChange(service.id, e.target.value)}
                                                className={styles.formPage__customPriceInput}
                                                min="0"
                                                step="1"
                                                placeholder="Enter custom price"
                                            />
                                            <span className={styles.formPage__priceCurrency}>USD</span>
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>
                    );
                })}

                {!isNew && (
                    <Button 
                        variant="danger" 
                        onClick={() => setIsModalOpen(true)}
                        style={{ width: '100%' }}
                    >
                        Delete barber
                    </Button>
                )}
            </div>
            <DeleteConfirmationModal 
                isOpen={isModalOpen}
                onClose={() => setIsModalOpen(false)}
                onConfirm={handleDelete}
            />
        </div>
    );
};

export default MasterFormPage;