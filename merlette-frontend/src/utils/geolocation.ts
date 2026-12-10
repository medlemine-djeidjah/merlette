/** Call from a user click so browsers can display their location permission prompt. */
export function getCurrentLocation(): Promise<GeolocationPosition> {
  if (!window.isSecureContext) {
    return Promise.reject(new Error('La localisation nécessite une connexion HTTPS. Ouvrez la version sécurisée du site ou collez un lien de carte.'))
  }
  if (!navigator.geolocation) {
    return Promise.reject(new Error('La localisation est indisponible dans ce navigateur. Collez un lien de carte.'))
  }
  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(resolve, error => {
      const message = error.code === 1
        ? 'Autorisez la localisation dans les paramètres du site (icône à gauche de l’adresse) et de votre appareil, puis réessayez.'
        : error.code === 3
          ? 'La recherche de position a expiré. Réessayez ou collez un lien de carte.'
          : 'Position indisponible. Vérifiez le service de localisation du navigateur et de votre appareil, ou collez un lien de carte.'
      reject(new Error(message))
    }, { enableHighAccuracy: false, timeout: 15000, maximumAge: 60000 })
  })
}
