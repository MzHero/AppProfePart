// Textos legales: Términos y Condiciones y Política de Privacidad (los muestra app/legal/[doc].tsx).
// Los datos entre corchetes ([NOMBRE…], [EMAIL DE CONTACTO]…) faltan completar antes de publicar.

export interface LegalParagraph {
  /** Numeración del punto, p. ej. "1.1". */
  n: string;
  text: string;
  /** Lista que sigue al texto del punto. */
  bullets?: string[];
}

export interface LegalSection {
  title: string;
  paragraphs: LegalParagraph[];
}

export interface LegalDoc {
  title: string;
  sections: LegalSection[];
}

const RESPONSABLE =
  '[NOMBRE Y APELLIDO O RAZÓN SOCIAL DEL RESPONSABLE], CUIT/CUIL [NÚMERO], con domicilio en [DOMICILIO COMPLETO], Argentina';
const EMAIL = '[EMAIL DE CONTACTO]';

const terms: LegalDoc = {
  title: 'Términos y Condiciones',
  sections: [
    {
      title: '1. Aceptación y uso del servicio',
      paragraphs: [
        {
          n: '1.1',
          text: `Estos Términos y Condiciones regulan el uso de Particuldando (la "App"), un servicio que permite a alumnos encontrar y contactar a profesores particulares. La App es operada por ${RESPONSABLE} ("Particuldando", "nosotros" o "nuestro").`,
        },
        {
          n: '1.2',
          text: 'Al registrarte o usar la App aceptás estos Términos y la Política de Privacidad. Si no estás de acuerdo, no uses la App.',
        },
        {
          n: '1.3',
          text: 'Para registrarte tenés que ser mayor de 18 años. Los menores de edad solo pueden usar la App con la autorización y supervisión de su madre, padre o representante legal, que es responsable de esa cuenta.',
        },
        {
          n: '1.4',
          text: 'Los datos que cargues al registrarte (nombre, correo electrónico y los que se indiquen como obligatorios) deben ser verdaderos y estar actualizados. Sos responsable de mantener la confidencialidad de tu contraseña y de lo que se haga con tu cuenta.',
        },
        {
          n: '1.5',
          text: 'Hay dos tipos de usuarios: alumnos, que buscan clases, y profesores, que las ofrecen. Cada cuenta es de un solo tipo: para usar ambos perfiles hay que crear una cuenta para cada uno, con correos distintos.',
        },
      ],
    },
    {
      title: '2. Cómo funciona la App y su costo',
      paragraphs: [
        {
          n: '2.1',
          text: 'Particuldando es una plataforma de contacto. Permite que los alumnos busquen perfiles de profesores y les envíen solicitudes de clases, y que los profesores publiquen sus avisos y respondan.',
        },
        {
          n: '2.2',
          text: 'Las clases se acuerdan y se prestan directamente entre alumno y profesor. Particuldando no es parte de ese acuerdo, no dicta las clases, no garantiza su calidad, resultado ni disponibilidad, y no es empleadora de los profesores. Cada profesor es responsable de su situación fiscal y de emitir las facturas que correspondan.',
        },
        {
          n: '2.3',
          text: 'Por ahora, el uso de la App es gratuito para alumnos y profesores. Si en el futuro se incorpora algún cargo, te lo informaremos con anticipación, con el precio final en pesos argentinos con impuestos incluidos, y nunca se aplicará a servicios ya contratados sin tu aceptación expresa.',
        },
        {
          n: '2.4',
          text: 'Los mensajes entre usuarios no deben incluir teléfonos, correos, enlaces ni otros datos para continuar el contacto fuera de la App hasta que ambas partes hayan aceptado la solicitud. Los mensajes que los incluyan pueden ser filtrados automáticamente por razones de seguridad y prevención de fraudes.',
        },
        {
          n: '2.5',
          text: 'Los alumnos pueden enviar las solicitudes que consideren necesarias. Las solicitudes tienen como único objetivo el contacto entre alumnos y profesores.',
        },
      ],
    },
    {
      title: '3. Conducta, moderación y suspensión',
      paragraphs: [
        {
          n: '3.1',
          text: 'Te comprometés a usar la App de buena fe y a no:',
          bullets: [
            'suplantar la identidad de otra persona ni publicar información falsa o engañosa;',
            'publicar contenido ilegal, discriminatorio, violento, sexual u ofensivo;',
            'acosar, amenazar o presionar a otros usuarios;',
            'usar la App para spam, publicidad no autorizada o estafas;',
            'intentar acceder sin autorización a cuentas, sistemas o datos de otros.',
          ],
        },
        {
          n: '3.2',
          text: 'Los profesores se comprometen a que su perfil, títulos, experiencia y precios sean reales, y a respetar los acuerdos que cierren con sus alumnos.',
        },
        {
          n: '3.3',
          text: 'Los usuarios pueden valorar y comentar a otros. Esas valoraciones deben reflejar una experiencia real y se muestran en el perfil público de quien las recibe, junto con el nombre y la foto de su autor.',
        },
        {
          n: '3.4',
          text: 'Podemos revisar el contenido y los mensajes con medios automáticos y manuales para prevenir fraudes, hacer cumplir estos Términos y atender denuncias. Nunca usamos tus mensajes con fines publicitarios y no tomamos decisiones únicamente automatizadas sobre tu cuenta.',
        },
        {
          n: '3.5',
          text: `Si incumplís estos Términos o recibimos denuncias fundadas, podemos retirar contenido, suspender o dar de baja tu cuenta. Salvo urgencia, te avisaremos el motivo por el correo registrado y podrás responder escribiendo a ${EMAIL}.`,
        },
      ],
    },
    {
      title: '4. Responsabilidad, consumidores y jurisdicción',
      paragraphs: [
        {
          n: '4.1',
          text: 'Los alumnos son consumidores en los términos de la Ley 24.240 de Defensa del Consumidor. Nada de estos Términos limita los derechos que esa ley y el Código Civil y Comercial te reconocen, y toda cláusula que lo hiciera se tendrá por no escrita.',
        },
        {
          n: '4.2',
          text: 'Particuldando responde por el funcionamiento de la plataforma y por los daños que cause por su propia culpa o dolo. No responde por lo que los usuarios acuerden, hagan o dejen de hacer entre sí, ni por la información que ellos publiquen, sin perjuicio de lo que la ley disponga en cada caso.',
        },
        {
          n: '4.3',
          text: 'Hacemos esfuerzos razonables para que la App funcione sin interrupciones, pero puede haber cortes por mantenimiento o por causas ajenas a nosotros.',
        },
        {
          n: '4.4',
          text: 'Si ofrecemos un servicio pago contratado a distancia, tendrás derecho de arrepentimiento dentro de los 10 días corridos desde la contratación, a través del botón de arrepentimiento visible en la App, y podrás darte de baja por el mismo medio por el que contrataste.',
        },
        {
          n: '4.5',
          text: 'Estos Términos se rigen por las leyes de la República Argentina. Ante cualquier controversia, el consumidor puede elegir entre los tribunales de su domicilio o los del domicilio de [DOMICILIO DEL RESPONSABLE]. Para reclamos de consumo también podés acudir a la autoridad de defensa del consumidor de tu jurisdicción.',
        },
        {
          n: '4.6',
          text: 'Podemos modificar estos Términos. Te avisaremos dentro de la App o por correo con antelación razonable, y si no estás de acuerdo podrás darte de baja sin costo.',
        },
      ],
    },
  ],
};

const privacy: LegalDoc = {
  title: 'Política de Privacidad',
  sections: [
    {
      title: '5. Responsable y marco legal',
      paragraphs: [
        {
          n: '5.1',
          text: `El responsable del tratamiento de tus datos personales es ${RESPONSABLE}. Podés escribirnos a ${EMAIL}.`,
        },
        {
          n: '5.2',
          text: 'Esta Política describe cómo recolectamos, usamos y protegemos tus datos personales en Particuldando, de acuerdo con la Ley 25.326 de Protección de los Datos Personales, su decreto reglamentario 1558/2001 y las normas de la Agencia de Acceso a la Información Pública (AAIP).',
        },
        {
          n: '5.3',
          text: 'Nuestra base de datos de usuarios está [inscripta / en trámite de inscripción] en el Registro Nacional de Bases de Datos Personales de la AAIP con el número [NÚMERO DE INSCRIPCIÓN].',
        },
        {
          n: '5.4',
          text: `Al registrarte y marcar la casilla de aceptación, das tu consentimiento libre, expreso e informado para el tratamiento de tus datos según esta Política. Podés revocarlo en cualquier momento escribiendo a ${EMAIL}, sin efecto retroactivo.`,
        },
      ],
    },
    {
      title: '6. Datos que recogemos y para qué los usamos',
      paragraphs: [
        {
          n: '6.1',
          text: 'Datos que nos das. Nombre, correo electrónico, tipo de cuenta (alumno o profesor) y contraseña (salvo que ingreses con Google) son obligatorios. Si querés, también podés cargar foto, fecha de nacimiento y una descripción de tu perfil; los profesores, además, sus materias, precio por hora y experiencia. También guardamos los mensajes que envíes, las sesiones de estudio que registres y las valoraciones que hagas y recibas. Solo pedimos los datos necesarios para el servicio.',
        },
        {
          n: '6.2',
          text: 'Ubicación. Si lo autorizás en tu dispositivo, usamos tu ubicación para mostrar a qué distancia están los profesores. La ubicación de los alumnos se usa solo para calcular esa distancia y no se guarda. La de los profesores se guarda redondeada (alrededor de 100 metros) para poder aparecer en las búsquedas. Nunca mostramos la ubicación de nadie a otros usuarios: solo una distancia aproximada.',
        },
        {
          n: '6.3',
          text: 'Cuenta de Google. Si te registrás o ingresás con tu cuenta de Google, Google nos informa tu nombre, tu correo electrónico y tu foto de perfil. Usamos el nombre y el correo para crear tu cuenta; la foto de Google no la guardamos. Nunca recibimos tu contraseña de Google ni otros datos de esa cuenta.',
        },
        {
          n: '6.4',
          text: 'Datos que se recogen automáticamente. Dirección IP, tipo de dispositivo, sistema operativo, versión de la App, fecha y hora de acceso, y registros de uso y errores.',
        },
        {
          n: '6.5',
          text: 'Usamos tus datos para:',
          bullets: [
            'crear y administrar tu cuenta y tu perfil;',
            'permitir que alumnos y profesores se encuentren y se contacten;',
            'enviarte avisos del servicio (solicitudes recibidas, cambios en estos Términos);',
            'atender tus consultas y reclamos;',
            'prevenir fraudes, abusos y usos contrarios a los Términos;',
            'mejorar la App mediante estadísticas y análisis de uso;',
            'enviarte novedades de Particuldando, solo si lo aceptás, y con una opción simple para darte de baja.',
          ],
        },
        {
          n: '6.6',
          text: 'No usamos tus datos para fines distintos de los indicados ni los vendemos a terceros. Si los datos tuvieran que usarse para una finalidad nueva, te lo informaremos y pediremos tu consentimiento.',
        },
      ],
    },
    {
      title: '7. Con quién compartimos tus datos y transferencias al exterior',
      paragraphs: [
        {
          n: '7.1',
          text: 'Otros usuarios. Tu perfil público es visible para quienes usan la App: nombre, foto, descripción y valoraciones; en el caso de los profesores, además, materias, precio, experiencia, edad (calculada a partir de la fecha de nacimiento, si la cargaste) y la distancia aproximada. Tu correo electrónico y tu fecha de nacimiento nunca se muestran a otros usuarios. Los mensajes solo los ven las dos personas de la conversación, y el chat se habilita recién cuando el profesor acepta la solicitud.',
        },
        {
          n: '7.2',
          text: 'Proveedores de servicios. Usamos terceros que tratan datos por nuestra cuenta: Firebase, de Google (base de datos, sistema de cuentas, inicio de sesión con Google, funciones del servidor y almacenamiento de fotos), Expo (compilación y distribución de la App) y [PROVEEDOR DE ENVÍO DE CORREOS, si se usa uno propio]. Solo reciben los datos necesarios y están obligados a protegerlos.',
        },
        {
          n: '7.3',
          text: 'Transferencias internacionales. Algunos de estos proveedores tienen servidores fuera de Argentina: la base de datos, las fotos y las funciones del servidor están alojadas en Brasil (São Paulo), y el sistema de cuentas de Firebase procesa datos en Estados Unidos. Esos países pueden no tener un nivel de protección equivalente al argentino. Al aceptar esta Política consentís esa transferencia, y nos aseguramos de contar con contratos o garantías que protejan tus datos.',
        },
        {
          n: '7.4',
          text: 'Autoridades. Podemos revelar datos si lo exige una orden judicial o una autoridad competente, o para defender nuestros derechos o prevenir un daño grave.',
        },
        {
          n: '7.5',
          text: 'Reestructuración. Si Particuldando se transfiere a otro responsable, tus datos podrán pasar a él, que deberá respetar esta Política, y te lo avisaremos.',
        },
        {
          n: '7.6',
          text: 'Los enlaces a sitios de terceros se rigen por las políticas de privacidad de esos sitios, de las que no somos responsables.',
        },
      ],
    },
    {
      title: '8. Conservación, seguridad, derechos, menores y cambios',
      paragraphs: [
        {
          n: '8.1',
          text: 'Conservación. Guardamos tus datos mientras tu cuenta esté activa. Si la eliminás, los borramos o anonimizamos, salvo los que debamos conservar por obligaciones legales o para defender derechos, y los de cuentas suspendidas por incumplimientos, que guardamos el tiempo necesario para evitar reincidencias.',
        },
        {
          n: '8.2',
          text: 'Seguridad. Aplicamos medidas técnicas y organizativas razonables para proteger tus datos contra accesos no autorizados, pérdida o alteración (por ejemplo, conexiones cifradas y contraseñas protegidas). Ningún sistema es infalible. Si hay un incidente de seguridad que te afecte, te lo informaremos y lo comunicaremos a la AAIP cuando corresponda.',
        },
        {
          n: '8.3',
          text: `Tus derechos. Tenés derecho a acceder a tus datos, rectificarlos, actualizarlos y suprimirlos, y a oponerte a su uso con fines de marketing. El acceso es gratuito a intervalos no inferiores a seis meses, salvo que acredites un interés legítimo. Para ejercerlos escribí a ${EMAIL} indicando tu nombre y el correo de tu cuenta; responderemos dentro de los plazos legales.`,
        },
        {
          n: '8.4',
          text: 'Aviso legal obligatorio. El titular de los datos personales tiene la facultad de ejercer el derecho de acceso a los mismos en forma gratuita a intervalos no inferiores a seis meses, salvo que se acredite un interés legítimo al efecto, conforme lo establecido en el artículo 14, inciso 3 de la Ley N° 25.326.',
        },
        {
          n: '8.5',
          text: 'La AAIP, en su carácter de Órgano de Control de la Ley N° 25.326, tiene la atribución de atender las denuncias y reclamos que interpongan quienes resulten afectados en sus derechos por incumplimiento de las normas de protección de datos personales. Podés comunicarte con la AAIP en www.argentina.gob.ar/aaip.',
        },
        {
          n: '8.6',
          text: 'Menores. La App está dirigida a mayores de 18 años. No recolectamos intencionalmente datos de menores sin autorización de su representante legal. Si detectás que un menor se registró sin autorización, escribinos y eliminaremos la cuenta.',
        },
        {
          n: '8.7',
          text: 'Marketing. Solo te enviaremos comunicaciones comerciales si las aceptaste, y cada una incluirá un modo sencillo de darte de baja.',
        },
        {
          n: '8.8',
          text: 'Cambios. Si modificamos esta Política, la publicaremos en la App y te avisaremos cuando el cambio sea importante.',
        },
      ],
    },
  ],
};

export const LEGAL_DOCS = { terms, privacy } as const;
export type LegalDocId = keyof typeof LEGAL_DOCS;
