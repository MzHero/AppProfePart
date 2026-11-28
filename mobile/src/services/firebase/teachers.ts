// Búsqueda de profesores con la Cloud Function searchTeachers (geohash en el servidor).
// Se envían las coordenadas del alumno; vuelve solo la distancia redondeada.
import type { Coords, Subject } from '@/types/models';
import type { TeacherService } from '../types';
import { call } from './client';
import { toTeacher, type TeacherResult } from './mappers';

const origin = (coords?: Coords | null) =>
  coords ? { lat: coords.latitude, lng: coords.longitude } : {};

async function search(params: Record<string, unknown>) {
  const { teachers } = await call<{ teachers: TeacherResult[] }>('searchTeachers', params);
  return teachers.map(toTeacher);
}

export const firebaseTeacherService: TeacherService = {
  listNearby({ maxDistanceKm, query, subjectId, coords }) {
    return search({
      ...origin(coords),
      // Sin ubicación no se puede filtrar por distancia: se listan todos.
      ...(coords && { maxKm: maxDistanceKm }),
      ...(query?.trim() && { query: query.trim() }),
      ...(subjectId && { subjectId }),
    });
  },

  async listSubjects({ maxDistanceKm, coords }) {
    const { subjects } = await call<{ subjects: Subject[] }>('availableSubjects', {
      ...origin(coords),
      ...(coords && { maxKm: maxDistanceKm }),
    });
    return subjects;
  },

  getSwipeDeck(coords) {
    return search({ ...origin(coords), onlyUnseen: true, limit: 30 });
  },

  async getById(id, coords) {
    const [teacher] = await search({ ...origin(coords), teacherId: id });
    if (!teacher) throw new Error('Profesor no disponible');
    return teacher;
  },

  async updateMyLocation(coords) {
    await call('setMyLocation', { lat: coords.latitude, lng: coords.longitude });
  },
};
