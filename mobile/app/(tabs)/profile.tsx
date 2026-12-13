import React from 'react';
import ProfileView from '../../src/components/ProfileView';
import { useAuth } from '../../src/context/AuthContext';

export default function MyProfile() {
  const { user } = useAuth();
  return user ? <ProfileView userId={user.id} /> : null;
}
