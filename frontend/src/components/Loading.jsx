import React from 'react';

function LoadingSpinner({ size = 40, color = 'var(--accent-blue)' }) {
  return (
    <div
      style={{
        width: `${size}px`,
        height: `${size}px`,
        border: `3px solid var(--border-color)`,
        borderTop: `3px solid ${color}`,
        borderRadius: '50%',
        animation: 'spin 1s linear infinite'
      }}
    />
  );
}

function Loading({
  message = 'Loading...',
  size = 40,
  fullScreen = false,
  overlay = false
}) {
  const containerStyle = {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '1rem',
    ...(fullScreen ? {
      position: 'fixed',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      zIndex: 9999
    } : {}),
    ...(overlay ? {
      backgroundColor: 'rgba(0, 0, 0, 0.5)',
      backdropFilter: 'blur(4px)'
    } : {})
  };

  return (
    <div style={containerStyle}>
      <LoadingSpinner size={size} />
      {message && (
        <div style={{
          color: 'var(--text-muted)',
          fontSize: '0.9rem',
          textAlign: 'center'
        }}>
          {message}
        </div>
      )}
    </div>
  );
}

function LoadingButton({ loading, children, disabled, onClick, className = '', ...props }) {
  return (
    <button
      className={`btn ${className}`}
      disabled={disabled || loading}
      onClick={onClick}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '0.5rem',
        position: 'relative',
        ...(loading ? { paddingRight: '3rem' } : {})
      }}
      {...props}
    >
      {loading && (
        <div style={{
          position: 'absolute',
          right: '1rem',
          top: '50%',
          transform: 'translateY(-50%)'
        }}>
          <LoadingSpinner size={16} color="currentColor" />
        </div>
      )}
      {children}
    </button>
  );
}

function LoadingOverlay({ show, message, children }) {
  return (
    <div style={{ position: 'relative' }}>
      {children}
      {show && (
        <div style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: 'rgba(0, 0, 0, 0.3)',
          backdropFilter: 'blur(2px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 10,
          borderRadius: 'inherit'
        }}>
          <Loading message={message} />
        </div>
      )}
    </div>
  );
}

export default Loading;
export { LoadingSpinner, LoadingButton, LoadingOverlay };