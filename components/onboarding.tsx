import React, { useState } from 'react';
import { StyleSheet, View, Dimensions, TouchableOpacity } from 'react-native';
import { Text, Button, IconButton } from 'react-native-paper';
import Animated, { 
  FadeIn, 
  FadeOut, 
  SlideInRight, 
  SlideOutLeft,
  useAnimatedStyle,
  withSpring,
  withTiming
} from 'react-native-reanimated';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';

const { width, height } = Dimensions.get('window');

type Step = {
  id: string;
  title: string;
  description: string;
  icon: string;
  color: string;
};

const STEPS: Step[] = [
  {
    id: 'welcome',
    title: 'Zamar Relief Field',
    description: 'Empowering humanitarian teams with smart data collection and real-time field context.',
    icon: 'palm-tree',
    color: '#67e8f9',
  },
  {
    id: 'map',
    title: 'Operational Map',
    description: 'Explore your surroundings. Visualize critical infrastructure, water points, and health facilities even offline.',
    icon: 'map-marker-radius',
    color: '#38bdf8',
  },
  {
    id: 'collect',
    title: 'Smart Records',
    description: 'Capture field data instantly. Notes and locations are automatically enriched with administrative context.',
    icon: 'clipboard-check-outline',
    color: '#818cf8',
  },
  {
    id: 'camera',
    title: 'Advanced Camera',
    description: 'Document your impact. Capture GPS-tagged photos and videos to provide immutable field evidence.',
    icon: 'camera-iris',
    color: '#2dd4bf',
  },
  {
    id: 'ready',
    title: 'Ready for the Field',
    description: 'All your data stays local and secure. Share reports anytime via CSV or high-end image exports.',
    icon: 'shield-check-outline',
    color: '#67e8f9',
  },
];

type OnboardingProps = {
  onComplete: () => void;
};

export function Onboarding({ onComplete }: OnboardingProps) {
  const [currentStep, setCurrentStep] = useState(0);
  const step = STEPS[currentStep];

  const handleNext = () => {
    if (currentStep < STEPS.length - 1) {
      setCurrentStep(currentStep + 1);
    } else {
      onComplete();
    }
  };

  const handleBack = () => {
    if (currentStep > 0) {
      setCurrentStep(currentStep - 1);
    }
  };

  return (
    <View style={styles.container}>
      <LinearGradient
        colors={['#050913', '#0a1229', '#050913']}
        style={StyleSheet.absoluteFill}
      />

      <Animated.View 
        key={step.id}
        entering={SlideInRight.duration(400)}
        exiting={SlideOutLeft.duration(400)}
        style={styles.stepContainer}
      >
        <View style={[styles.iconCircle, { borderColor: step.color + '40' }]}>
          <LinearGradient
            colors={[step.color + '20', 'transparent']}
            style={styles.iconGradient}
          />
          <MaterialCommunityIcons name={step.icon as any} size={80} color={step.color} />
        </View>

        <View style={styles.textContainer}>
          <Text variant="displaySmall" style={[styles.title, { color: step.color }]}>
            {step.title}
          </Text>
          <Text variant="bodyLarge" style={styles.description}>
            {step.description}
          </Text>
        </View>
      </Animated.View>

      <View style={styles.footer}>
        <View style={styles.pagination}>
          {STEPS.map((_, i) => (
            <View 
              key={i} 
              style={[
                styles.dot, 
                { backgroundColor: i === currentStep ? step.color : 'rgba(255,255,255,0.1)' },
                i === currentStep && { width: 24 }
              ]} 
            />
          ))}
        </View>

        <View style={styles.actions}>
          {currentStep > 0 ? (
            <IconButton
              icon="chevron-left"
              mode="contained-tonal"
              containerColor="rgba(255,255,255,0.05)"
              iconColor="#94a3b8"
              size={32}
              onPress={handleBack}
            />
          ) : <View style={{ width: 64 }} />}

          <Button 
            mode="contained" 
            onPress={handleNext}
            style={[styles.nextBtn, { backgroundColor: step.color }]}
            labelStyle={styles.nextBtnLabel}
            contentStyle={styles.nextBtnContent}
          >
            {currentStep === STEPS.length - 1 ? "GET STARTED" : "NEXT"}
          </Button>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#050913',
  },
  stepContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 40,
  },
  iconCircle: {
    width: 200,
    height: 200,
    borderRadius: 100,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 60,
    overflow: 'hidden',
  },
  iconGradient: {
    ...StyleSheet.absoluteFillObject,
  },
  textContainer: {
    alignItems: 'center',
    gap: 20,
  },
  title: {
    textAlign: 'center',
    fontWeight: '900',
    letterSpacing: -0.5,
  },
  description: {
    textAlign: 'center',
    color: '#94a3b8',
    lineHeight: 28,
    opacity: 0.9,
  },
  footer: {
    padding: 40,
    paddingBottom: 60,
    gap: 40,
  },
  pagination: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 8,
  },
  dot: {
    height: 8,
    width: 8,
    borderRadius: 4,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  nextBtn: {
    borderRadius: 20,
    flex: 1,
    marginLeft: 20,
  },
  nextBtnContent: {
    height: 64,
  },
  nextBtnLabel: {
    fontSize: 16,
    fontWeight: '900',
    color: '#050913',
  },
});
