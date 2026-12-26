import type { NextFunction, Request, Response } from 'express';
import { getVerifiedSession } from '../auth/session.js';
import {
  foodSupplyRepository,
  type AuthenticatedUserDto,
} from '../repositories/foodSupplyRepository.js';

export function resolveActor(req: Request): AuthenticatedUserDto | null {
  const session = getVerifiedSession(req);
  if (!session) return null;
  return foodSupplyRepository.getUserById(session.uid, session.ver);
}

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const actor = resolveActor(req);
  if (!actor) {
    res.status(401).json({
      message: 'Phiên đăng nhập đã hết hạn hoặc không hợp lệ. Vui lòng đăng nhập lại.',
    });
    return;
  }
  res.locals.actor = actor;
  next();
}

export function getActor(res: Response): AuthenticatedUserDto {
  return res.locals.actor as AuthenticatedUserDto;
}

export function hasPermission(actor: AuthenticatedUserDto, perm: string): boolean {
  return actor.permissions.includes(perm);
}

export function hasAnyPermission(
  actor: AuthenticatedUserDto,
  perms: readonly string[],
): boolean {
  return perms.some((p) => actor.permissions.includes(p));
}

export function scopedReadSchoolId(
  actor: AuthenticatedUserDto,
  requested: string | undefined | null,
): string {
  if (actor.schoolId) {
    return actor.schoolId;
  }
  return requested && requested.trim() ? requested.trim() : 'ALL';
}

export function scopedReadSupplierId(
  actor: AuthenticatedUserDto,
  requested: string | undefined | null,
): string {
  if (actor.supplierId) {
    return actor.supplierId;
  }
  return requested && requested.trim() ? requested.trim() : 'ALL';
}

export function assertWriteSchoolScope(
  actor: AuthenticatedUserDto,
  targetSchoolId: string | null | undefined,
  res: Response,
): boolean {
  if (actor.schoolId && targetSchoolId && actor.schoolId !== targetSchoolId) {
    res.status(403).json({
      message: 'Bạn chỉ được phép thao tác dữ liệu thuộc phạm vi trường học của mình.',
    });
    return false;
  }
  return true;
}

export function assertWriteSupplierScope(
  actor: AuthenticatedUserDto,
  targetSupplierId: string | null | undefined,
  res: Response,
): boolean {
  if (actor.supplierId && targetSupplierId && actor.supplierId !== targetSupplierId) {
    res.status(403).json({
      message: 'Bạn chỉ được phép thao tác dữ liệu thuộc đơn vị cung ứng của mình.',
    });
    return false;
  }
  return true;
}
