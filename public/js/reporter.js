// API base URL
const API_URL = 'http://localhost:5000/api/reporters';

// Toast function
function showToast(message, isSuccess = true) {
  const toast = document.getElementById('liveToast');
  const toastMessage = document.getElementById('toastMessage');
  const icon = toast.querySelector('i');
  
  toastMessage.textContent = message;
  icon.className = isSuccess ? 'fas fa-check-circle' : 'fas fa-exclamation-circle';
  toast.style.backgroundColor = isSuccess ? '#d4edda' : '#f8d7da';
  toast.style.color = isSuccess ? '#155724' : '#721c24';
  
  toast.classList.add('show');
  
  setTimeout(() => {
    toast.classList.remove('show');
  }, 3000);
}

// Form validation
function validateForm(formData) {
  // Phone validation (at least 10 digits)
  const phoneDigits = formData.phone.replace(/\D/g, '');
  if (phoneDigits.length < 10) {
    showToast('Please enter a valid phone number with at least 10 digits', false);
    return false;
  }

  // PIN validation (exactly 6 digits)
  if (!/^\d{6}$/.test(formData.pin)) {
    showToast('PIN code must be exactly 6 digits', false);
    return false;
  }

  // Email validation (if provided)
  if (formData.email && !/^\S+@\S+\.\S+$/.test(formData.email)) {
    showToast('Please enter a valid email address', false);
    return false;
  }

  return true;
}

// Handle form submission
document.getElementById('reporterForm').addEventListener('submit', async function(e) {
  e.preventDefault();
  
  // Get form data
  const formData = {
    fullName: document.getElementById('fullName').value.trim(),
    phone: document.getElementById('phone').value.trim(),
    email: document.getElementById('email').value.trim(),
    address: document.getElementById('address').value.trim(),
    pin: document.getElementById('pin').value.trim(),
    idproof: document.getElementById('idproof').value.trim(),
    message: document.getElementById('message').value.trim()
  };
  
  // Validate form
  if (!validateForm(formData)) {
    return;
  }
  
  try {
    // Show loading state
    const submitBtn = document.querySelector('.btn-submit');
    const originalText = submitBtn.innerHTML;
    submitBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Submitting...';
    submitBtn.disabled = true;
    
    // Send data to backend
    const response = await fetch(API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(formData)
    });
    
    const result = await response.json();
    
    if (result.success) {
      // Show success message
      showToast('Application submitted successfully!');
      
      // Log to console as requested
      console.log('Reporter application saved to MongoDB:', formData);
      console.log('Server response:', result);
      
      // Reset form
      document.getElementById('reporterForm').reset();
      
      // Keep data in-memory for the current session only (no browser storage).
      window.reporterApplications = window.reporterApplications || [];
      window.reporterApplications.push({
        ...formData,
        submittedAt: new Date().toISOString(),
        id: result.data._id
      });
      
    } else {
      throw new Error(result.message || 'Failed to submit application');
    }
  } catch (error) {
    console.error('Error submitting application:', error);
    showToast(error.message || 'Error submitting application', false);
  } finally {
    // Reset button state
    const submitBtn = document.querySelector('.btn-submit');
    submitBtn.innerHTML = '<i class="fas fa-paper-plane"></i> Submit application';
    submitBtn.disabled = false;
  }
});

// Optional: Initialize in-memory list (resets on refresh; nothing is persisted locally).
document.addEventListener('DOMContentLoaded', function() {
  window.reporterApplications = window.reporterApplications || [];
});

// Optional: Add phone number formatting
document.getElementById('phone').addEventListener('input', function(e) {
  let value = e.target.value.replace(/\D/g, '');
  if (value.length > 10) {
    value = value.slice(0, 10);
  }
  if (value.length > 5) {
    value = value.slice(0, 5) + ' ' + value.slice(5);
  }
  e.target.value = value;
});

// Optional: Auto-format PIN to only allow digits
document.getElementById('pin').addEventListener('input', function(e) {
  e.target.value = e.target.value.replace(/\D/g, '').slice(0, 6);
});
