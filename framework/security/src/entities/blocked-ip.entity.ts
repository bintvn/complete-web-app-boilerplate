import { Column, Entity } from 'typeorm';
import { BaseEntity } from '@complete-web-app-boilerplate/core';

export enum BlockedIPType {
  IPV4 = 'ipv4',
  IPV6 = 'ipv6',
}

export enum BlockedIPStatus {
  BLOCKED = 'blocked',
  UNBLOCKED = 'unblocked',
}

@Entity('core__blocked_ip')
export class BlockedIPEntity extends BaseEntity {
  @Column({
    name: 'ip',
    type: 'varchar',
    length: 255,
  })
  ip: string;

  @Column({
    name: 'type',
    type: 'enum',
    enum: BlockedIPType,
  })
  type: string;

  @Column({
    name: 'status',
    type: 'enum',
    enum: BlockedIPStatus,
  })
  status: string;

  @Column({ type: 'text', nullable: true, default: null })
  reason: string | null;
}
