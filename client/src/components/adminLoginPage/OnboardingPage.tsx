import React, { useState, useEffect, useRef } from "react";
import { registerUser, loginAdmin, checkEmailAvailability } from "../../api/authApi";
import { createLocation } from "../../api/locationApi";
import TimeZoneSelector from "../location/TimeZoneSelector/TimeZoneSelector";
import styles from "./OnboardingPage.module.css";
import { dispatchOnboardingTipsRefresh } from "./OnboardingTipsWidget";
import { getPostOnboardingPath } from "../../constants/sidebarSections";

const OnboardingPage: React.FC = () => {
  const loadingStartedAt = useRef(0);
  const [formData, setFormData] = useState({
    username: "",
    password: "",
    shopName: "",
    address: "",
    timeZone: "America/New_York"
  });
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [currentStep, setCurrentStep] = useState(1);
  const totalSteps = 3;
  const [loadingPhase, setLoadingPhase] = useState(0);
  const [checkingEmail, setCheckingEmail] = useState(false);

  useEffect(() => {
    if (!loading) { setLoadingPhase(0); return; }
    setLoadingPhase(1);
    const t1 = setTimeout(() => setLoadingPhase(2), 1400);
    const t2 = setTimeout(() => setLoadingPhase(3), 3000);
    return () => { clearTimeout(t1); clearTimeout(t2); };
  }, [loading]);

  // Validation states
  const [errors, setErrors] = useState({
    username: "",
    password: "",
    shopName: "",
    address: "",
    avatar: ""
  });

  const validateStep1 = () => {
    let isValid = true;
    const newErrors = { username: "", password: "", shopName: "", address: "", avatar: "" };
    
    if (!formData.username) {
      newErrors.username = "Email is required";
      isValid = false;
    } else if (!/\S+@\S+\.\S+/.test(formData.username)) {
      newErrors.username = "Please enter a valid email address";
      isValid = false;
    }
    
    if (!formData.password) {
      newErrors.password = "Password is required";
      isValid = false;
    } else if (formData.password.length < 6) {
      newErrors.password = "Password must be at least 6 characters";
      isValid = false;
    }
    
    setErrors(newErrors);
    return isValid;
  };

  const validateStep2 = () => {
    let isValid = true;
    const newErrors = { username: "", password: "", shopName: "", address: "", avatar: "" };
    
    if (!formData.shopName) {
      newErrors.shopName = "Barbershop name is required";
      isValid = false;
    }
    
    if (!formData.address) {
      newErrors.address = "Street address is required";
      isValid = false;
    }
    
    setErrors(newErrors);
    return isValid;
  };

const LOADING_MIN_MS = 3200;

const redirectToProduct = () => {
  const elapsed = Date.now() - loadingStartedAt.current;
  const remaining = Math.max(0, LOADING_MIN_MS - elapsed);
  setTimeout(() => {
    window.location.href = getPostOnboardingPath();
  }, remaining + 300);
};

const handleRegister = async () => {
  setLoading(true);
  loadingStartedAt.current = Date.now();
  
  try {
    if (!formData.shopName || !formData.address) {
      throw new Error("Please fill in shop name and address before continuing");
    }

    const registerPayload = {
      username: formData.username,
      password: formData.password,
      shopName: formData.shopName,
      address: formData.address,
      timeZone: formData.timeZone,
      avatar: avatarFile || undefined
    };

    const registerResponse = await registerUser(registerPayload);
    
    if (!registerResponse.success) {
      throw new Error(registerResponse.message || "Registration error");
    }

    setMessage(registerResponse.message || "User successfully created!");
    
    if (registerResponse.token) {
      localStorage.clear();
      localStorage.setItem('accessToken', registerResponse.token);
      localStorage.setItem('username', registerResponse.user?.username || formData.username);
      localStorage.setItem('role', 'admin');
      
      const userInfo = {
          id: registerResponse.user?.id,
          username: registerResponse.user?.username || formData.username,
          role: 'admin'
      };
      localStorage.setItem('user', JSON.stringify(userInfo));
      localStorage.setItem('onboardingCompleted', 'true');
      sessionStorage.setItem('onboardingJustCompleted', 'true');
      
      await new Promise(resolve => setTimeout(resolve, 500));
      
      // Create location after registration
      try {
        const location = await createLocation({
          name: formData.shopName,
          address: formData.address,
          timeZone: formData.timeZone
        });
        if (location.slug) {
          sessionStorage.setItem('onboardingLocationSlug', location.slug);
        }
        
      } catch (locationError) {
        console.error("❌ Error creating location:", locationError);
      }
      
    } else {
      try {
        const loginResponse = await loginAdmin({
          username: formData.username,
          password: formData.password
        });
        
        if (loginResponse && loginResponse.Token) {
          localStorage.setItem('accessToken', loginResponse.Token);
          localStorage.setItem('username', loginResponse.Username);
          localStorage.setItem('role', loginResponse.Role);
          localStorage.setItem('onboardingCompleted', 'true');
          sessionStorage.setItem('onboardingJustCompleted', 'true');
          
          // Create location after auto-login
          try {
            const location = await createLocation({
              name: formData.shopName,
              address: formData.address,
              timeZone: formData.timeZone
            });
            if (location.slug) {
              sessionStorage.setItem('onboardingLocationSlug', location.slug);
            }
            
          } catch (locationError) {
            console.error("❌ Error creating location:", locationError);
          }
        } else {
          throw new Error("Auto-login returned no token");
        }
      } catch (loginError) {
        console.error("❌ Auto-login failed:", loginError);
        throw new Error("Authentication failed after registration. Please try logging in manually.");
      }
    }
    
    localStorage.setItem('showOnboardingTips', 'true');
    localStorage.setItem('hasSeenOnboardingTips', 'false');
    dispatchOnboardingTipsRefresh();

    redirectToProduct();
    
  } catch (error: any) {
    console.error("ERROR during registration:", error);
    setMessage(error.message || "Registration error");
    alert(`Registration failed: ${error.message}`);
    setCurrentStep(2);
    setLoading(false);
  }
};

const handleNextStep = async () => {
  if (currentStep === 1) {
    if (!validateStep1()) return;

    setCheckingEmail(true);
    try {
      const result = await checkEmailAvailability(formData.username);
      if (!result.available) {
        setErrors((prev) => ({
          ...prev,
          username: result.message || "This email is already registered",
        }));
        return;
      }
      setCurrentStep(2);
    } catch (error: any) {
      setErrors((prev) => ({
        ...prev,
        username: error.message || "Could not verify email. Please try again.",
      }));
    } finally {
      setCheckingEmail(false);
    }
  } else if (currentStep === 2) {
    if (validateStep2()) {
      setCurrentStep(3);
      handleRegister();
    }
  }
};

  const handlePrevStep = () => {
    if (currentStep > 1) {
      setCurrentStep(currentStep - 1);
    }
  };

  const renderStepIndicator = () => (
    <div className={styles.steps}>
      {Array.from({ length: totalSteps }, (_, i) => i + 1).map((step) => (
        <div key={step} className={styles.step}>
          <div 
            className={`${styles.stepNumber} ${
              step === currentStep ? styles.stepNumberActive : 
              step < currentStep ? styles.stepNumberCompleted : 
              styles.stepNumberInactive
            }`}
          >
            {step < currentStep ? '✓' : step}
          </div>
          <div 
            className={`${styles.stepLabel} ${
              step === currentStep ? styles.stepLabelActive : 
              step < currentStep ? styles.stepLabelCompleted : 
              styles.stepLabelInactive
            }`}
          >
            {step === 1 && 'Account'}
            {step === 2 && 'Barbershop'}
            {step === 3 && 'Launch'}
          </div>
        </div>
      ))}
    </div>
  );

  const renderStep1 = () => (
    <div className={styles.stepContent}>
      <h2 className={styles.stepTitle}>Create your account</h2>

      <div className={styles.formGroup}>
        <label className={styles.label}>Email (for login):</label>
        <input
          type="email"
          placeholder="example@barbershop.com"
          value={formData.username}
          onChange={(e) => {
            setFormData({ ...formData, username: e.target.value });
            setErrors({ ...errors, username: "" });
          }}
          required
          className={`${styles.input} ${errors.username ? styles.inputError : ''}`}
        />
        {errors.username && <div className={styles.errorMessage}>{errors.username}</div>}
      </div>

      <div className={styles.formGroup}>
        <label className={styles.label}>Password:</label>
        <input
          type="password"
          placeholder="Minimum 6 characters"
          value={formData.password}
          onChange={(e) => {
            setFormData({ ...formData, password: e.target.value });
            setErrors({ ...errors, password: "" });
          }}
          required
          minLength={6}
          className={`${styles.input} ${errors.password ? styles.inputError : ''}`}
        />
        {errors.password && <div className={styles.errorMessage}>{errors.password}</div>}
      </div>
    </div>
  );

const renderStep2 = () => (
  <div className={styles.stepContent}>
    <h2 className={styles.stepTitle}>Barbershop information</h2>

    <div className={styles.formGroup}>
      <label className={styles.label}>Barbershop name:</label>
      <input
        type="text"
        placeholder="Barber Shop Name"
        value={formData.shopName}
        onChange={(e) => {
          setFormData({ ...formData, shopName: e.target.value });
          setErrors({ ...errors, shopName: "" });
        }}
        required
        className={`${styles.input} ${errors.shopName ? styles.inputError : ''}`}
      />
      {errors.shopName && <div className={styles.errorMessage}>{errors.shopName}</div>}
    </div>

    <div className={styles.formGroup}>
      <label className={styles.label}>Street Address:</label>
      <input
        type="text"
        placeholder="123 Main St"
        value={formData.address}
        onChange={(e) => {
          setFormData({ ...formData, address: e.target.value });
          setErrors({ ...errors, address: "" });
        }}
        required
        className={`${styles.input} ${errors.address ? styles.inputError : ''}`}
      />
      {errors.address && <div className={styles.errorMessage}>{errors.address}</div>}
    </div>

    <TimeZoneSelector
      value={formData.timeZone}
      onChange={(timeZone) => setFormData({ ...formData, timeZone })}
    />

    <div className={styles.formGroup}>
      <label className={styles.label}>Barbershop Logo (optional, recommended):</label>
      <div
        className={`${styles.avatarDropzone} ${avatarFile ? styles.avatarDropzoneHasFile : ''} ${errors.avatar ? styles.avatarDropzoneError : ''}`}
        onClick={() => document.getElementById('avatarUpload')?.click()}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          const file = e.dataTransfer.files[0];
          if (file && file.type.startsWith('image/')) {
            setAvatarFile(file);
            setErrors({ ...errors, avatar: "" });
          }
        }}
      >
        <input
          type="file"
          id="avatarUpload"
          accept="image/*"
          onChange={(e) => {
            if (e.target.files && e.target.files[0]) {
              setAvatarFile(e.target.files[0]);
              setErrors({ ...errors, avatar: "" });
            }
          }}
          className={styles.avatarInput}
        />
        {avatarFile ? (
          <div className={styles.avatarPreviewArea}>
            <img
              src={URL.createObjectURL(avatarFile)}
              alt="Logo preview"
              className={styles.avatarPreviewImage}
            />
            <div className={styles.avatarOverlay}>
              <span className={styles.avatarOverlayText}>Click to change</span>
            </div>
          </div>
        ) : (
          <div className={styles.avatarEmptyState}>
            <div className={styles.avatarUploadIcon}>
              <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
                <polyline points="17 8 12 3 7 8"/>
                <line x1="12" y1="3" x2="12" y2="15"/>
              </svg>
            </div>
            <p className={styles.avatarUploadTitle}>Click or drag & drop to upload</p>
            <p className={styles.avatarUploadHint}>JPG or PNG, max 5MB</p>
          </div>
        )}
      </div>
      {avatarFile && (
        <button
          type="button"
          className={styles.avatarRemoveBtn}
          onClick={() => setAvatarFile(null)}
        >
          Remove logo
        </button>
      )}
      {errors.avatar && <div className={styles.errorMessage}>{errors.avatar}</div>}
    </div>
  </div>
);

  const isStepValid = () => {
    if (currentStep === 1) {
      return formData.username && formData.password && formData.password.length >= 6;
    }
    if (currentStep === 2) {
      return formData.shopName && formData.address;
    }
    return true;
  };

  return (
    <div className={styles.onboardingWrapper}>
      {loading && currentStep === 3 && (
        <div className={styles.loadingOverlay}>
          <div className={styles.loadingCard}>
            <div className={styles.loadingRingWrap}>
              <div className={styles.loadingRing} />
            </div>
            <h3 className={styles.loadingHeading}>Setting things up…</h3>
            <div className={styles.loadingStepList}>
              {[
                { label: 'Creating your account', phase: 1 },
                { label: 'Configuring your barbershop', phase: 2 },
                { label: 'Opening your dashboard', phase: 3 },
              ].map(({ label, phase }) => (
                <div
                  key={phase}
                  className={`${styles.loadingStepRow} ${loadingPhase >= phase ? styles.loadingStepVisible : ''}`}
                >
                  <div className={`${styles.loadingStepIcon} ${
                    loadingPhase > phase ? styles.loadingStepIconDone :
                    loadingPhase === phase ? styles.loadingStepIconActive : ''
                  }`}>
                    {loadingPhase > phase && (
                      <svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
                        <path d="M2 5l2.5 2.5 3.5-4"/>
                      </svg>
                    )}
                  </div>
                  <span className={styles.loadingStepLabel}>{label}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
      <div className={styles.onboardingContainer}>
        <div className={styles.onboardingHeader}>
          <a href="/" className={styles.brand} aria-label="Barberium home">
            <svg className={styles.brandMark} viewBox="0 0 200 200" aria-hidden="true">
              <g transform="rotate(-20 100 100)"><polygon points="188,100 122,84 100,100 118,126" fill="#2196F3" /></g>
              <g transform="rotate(110 100 100)"><polygon points="165,100 118,88 100,100 112,116" fill="#2196F3" /></g>
              <g transform="rotate(220 100 100)"><polygon points="150,100 116,90 100,100 110,112" fill="#2196F3" /></g>
            </svg>
            <span className={styles.brandWord}>barberium</span>
          </a>
          <h1 className={styles.onboardingTitle}>Welcome to Barberium</h1>
        </div>

        {renderStepIndicator()}

        <div className={styles.onboardingForm}>
          {currentStep === 1 && renderStep1()}
          {currentStep === 2 && renderStep2()}

          {currentStep < 3 && (
            <div className={styles.formActions}>
              {currentStep > 1 && (
                <button
                  type="button"
                  onClick={handlePrevStep}
                  className={styles.secondaryButton}
                  disabled={loading}
                >
                  Back
                </button>
              )}
              
              <button
                type="button"
                onClick={handleNextStep}
                className={styles.primaryButton}
                disabled={loading || checkingEmail || !isStepValid()}
              >
                {checkingEmail ? 'Checking email...' : loading ? 'Processing...' : (currentStep === 2 ? 'Register' : 'Continue')}
              </button>
            </div>
          )}
        </div>

        {currentStep < 3 && (
          <div className={styles.loginLink}>
            Already have an account? <a href="/login">Sign in</a>
          </div>
        )}
      </div>
    </div>
  );
};

export default OnboardingPage;