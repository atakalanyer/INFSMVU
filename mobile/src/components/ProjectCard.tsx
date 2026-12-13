import React from 'react';
import { Pressable, View } from 'react-native';
import { Text } from './T';
import { Image } from 'expo-image';
import { LinearGradientFallback } from './util';
import { useRouter } from 'expo-router';
import { Card, Chip, Row } from './ui';
import { colors } from '../theme';
import { Project } from '../lib/mappers';
import { useAuth } from '../context/AuthContext';
import { Avatar } from './ui';

export default function ProjectCard({ project }: { project: Project }) {
  const router = useRouter();
  const { getUser } = useAuth();
  const owner = getUser(project.ownerId);
  const recruiting = project.status === 'Takım Arıyor';
  return (
    <Card style={{ padding: 0, overflow: 'hidden' }} onPress={() => router.push(`/project/${project.id}`)}>
      {project.image ? <Image source={{ uri: project.image }} style={{ height: 140 }} contentFit="cover" transition={150} /> : <LinearGradientFallback colors={project.accent} height={80} />}
      <View style={{ padding: 14, gap: 8 }}>
        <Row style={{ flexWrap: 'wrap' }}>
          <Chip label={project.type} />
          <Chip label={project.status} tone={recruiting ? 'gold' : project.status === 'Tamamlandı' ? 'success' : undefined} />
        </Row>
        <Text style={{ fontSize: 17, fontWeight: '800', color: colors.heading }}>{project.title}</Text>
        <Text style={{ color: colors.textSoft }} numberOfLines={3}>{project.summary}</Text>
        <Row style={{ flexWrap: 'wrap' }}>{project.technologies.slice(0, 4).map((t) => <Chip key={t} label={t} />)}</Row>
        <Pressable onPress={() => router.push(`/profile/${project.ownerId}`)}>
          <Row><Avatar uri={owner.avatar} name={owner.name} size={26} /><Text style={{ color: colors.muted, fontSize: 13 }}>{owner.name} · {project.likes} beğeni · {project.commentCount} yorum</Text></Row>
        </Pressable>
      </View>
    </Card>
  );
}
