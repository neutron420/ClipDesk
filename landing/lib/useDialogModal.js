import { useEffect } from 'react'

function isPointerOutsideDialog(event, dialog) {
  const rect = dialog.getBoundingClientRect()
  return (
    event.clientX < rect.left ||
    event.clientX > rect.right ||
    event.clientY < rect.top ||
    event.clientY > rect.bottom
  )
}

/**
 * Synchronizes a native HTML <dialog> with controlled React open state,
 * resets returnValue cleanly on close, guards Esc/light-dismiss while busy,
 * and adds a pointerdown/pointerup fallback where `closedby` is unsupported.
 */
export function useDialogModal(dialogRef, { isOpen, onClose, disabled = false }) {
  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return

    if (isOpen && !dialog.open) {
      dialog.showModal()
    } else if (!isOpen && dialog.open) {
      dialog.close()
    }
  }, [dialogRef, isOpen])

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return

    const handleCancel = (event) => {
      if (disabled) {
        event.preventDefault()
        return
      }
      event.preventDefault()
      onClose()
    }

    const handleClose = () => {
      dialog.returnValue = ''
      if (isOpen) onClose()
    }

    dialog.addEventListener('cancel', handleCancel)
    dialog.addEventListener('close', handleClose)

    // Light-dismiss fallback when `closedby="any"` is unsupported (e.g., Safari)
    let cleanupBackdrop = null
    if (typeof HTMLDialogElement !== 'undefined' && !('closedBy' in HTMLDialogElement.prototype)) {
      let pressedOutside = false
      const onPointerDown = (event) => {
        pressedOutside = isPointerOutsideDialog(event, dialog)
      }
      const onPointerUp = (event) => {
        if (!disabled && pressedOutside && isPointerOutsideDialog(event, dialog)) {
          onClose()
        }
        pressedOutside = false
      }
      dialog.addEventListener('pointerdown', onPointerDown)
      dialog.addEventListener('pointerup', onPointerUp)
      cleanupBackdrop = () => {
        dialog.removeEventListener('pointerdown', onPointerDown)
        dialog.removeEventListener('pointerup', onPointerUp)
      }
    }

    return () => {
      dialog.removeEventListener('cancel', handleCancel)
      dialog.removeEventListener('close', handleClose)
      if (cleanupBackdrop) cleanupBackdrop()
    }
  }, [dialogRef, isOpen, onClose, disabled])
}
